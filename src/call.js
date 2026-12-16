// Live phone calls: phone <-> this server <-> Gemini Live (native audio).
import crypto from 'crypto';
import { WebSocketServer } from 'ws';
import { Modality } from '@google/genai';
import { geminiClient, geminiJson, API_VERSIONS } from './llm.js';
import { callInstructions } from './personas.js';
import { checkAccessCode } from './auth.js';
import { addOutcome, setCurrent, saveCall, getCall } from './store.js';
import { publicView } from './personas.js';

const LIVE_MODELS = [
  process.env.GEMINI_LIVE_MODEL,
  'gemini-3.8-live',               // stable, lowest latency (default since Sept 2026)
  'gemini-4-live',                 // newest (Dec 2026), adds reasoning so can be slower to answer
  'gemini-3.1-flash-live-preview', // older fallbacks
  'gemini-2.5-flash-native-audio-preview-12-2025'
].filter(Boolean);

export const calls = new Map(); // callId -> { persona, transcript, audio, startedAt, endedAt, hungUpByProspect, model }
const MAX_AUDIO_BYTES = 16000 * 2 * 60 * 9; // keep 9 min of the caller's voice for feedback

function addLine(call, role, text) {
  if (!text) return;
  const last = call.transcript[call.transcript.length - 1];
  if (last && last.role === role) last.text += text;
  else call.transcript.push({ role, text });
}

// Open a Gemini Live session, trying each model until one finishes setup.
async function openLive(persona, handlers) {
  const config = {
    responseModalities: [Modality.AUDIO],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: persona.voice.name } } },
    systemInstruction: { parts: [{ text: callInstructions(persona) }] },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    tools: [{
      functionDeclarations: [{
        name: 'hang_up',
        description: 'Hang up the phone and end the call. Use only when your character would really end the call.'
      }]
    }]
  };

  let lastErr = 'Could not start the voice session';
  for (const model of LIVE_MODELS) for (const version of API_VERSIONS) {
    try {
      const session = await new Promise((resolve, reject) => {
        let ready = false;
        let s;
        const timer = setTimeout(() => reject(new Error('Voice session timed out')), 15000);
        const done = () => { clearTimeout(timer); resolve(s); };
        geminiClient(version).live.connect({
          model,
          config,
          callbacks: {
            onmessage: msg => {
              if (!ready && msg.setupComplete) { ready = true; if (s) done(); return; }
              if (ready) handlers.onmessage(msg);
            },
            onerror: e => { if (!ready) { clearTimeout(timer); reject(new Error(e?.message || 'Voice error')); } else handlers.onerror(e); },
            onclose: e => {
              if (!ready) { clearTimeout(timer); reject(new Error(e?.reason || `Closed (${e?.code})`)); }
              else handlers.onclose(e);
            }
          }
        }).then(sess => { s = sess; if (ready) done(); }).catch(err => { clearTimeout(timer); reject(err); });
      });
      return { session, model: `${model} (${version || 'v1'})` };
    } catch (e) {
      lastErr = e.message;
      console.warn(`Live model ${model} on ${version || 'v1'} failed: ${e.message}`);
    }
  }
  throw new Error(lastErr);
}

export function attachCallServer(httpServer, personaCache) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/call' });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://x');
    const send = obj => ws.readyState === 1 && ws.send(JSON.stringify(obj));
    if (!checkAccessCode(url.searchParams.get('code'))) { send({ type: 'error', message: 'Wrong access code' }); return ws.close(); }
    const persona = personaCache.get(url.searchParams.get('id'));
    if (!persona) { send({ type: 'error', message: 'That prospect expired. Swipe to a new one.' }); return ws.close(); }

    const callId = crypto.randomUUID();
    const call = { id: callId, persona, transcript: [], audio: [], audioBytes: 0, startedAt: null, endedAt: null, hungUpByProspect: false };
    calls.set(callId, call);
    if (calls.size > 50) calls.delete(calls.keys().next().value);
    setCurrent(persona);

    let live;
    let closed = false;
    const finish = (reason) => {
      if (closed) return;
      closed = true;
      call.endedAt = Date.now();
      try { live?.session.close(); } catch {}
      send({ type: 'ended', callId, reason });
      setTimeout(() => ws.close(), 300);
      // Report starts on the server right away, even if the phone closes the app.
      if (call.startedAt) analyseCall(callId).catch(e => console.error('analysis failed:', e.message));
    };

    try {
      live = await openLive(persona, {
        onmessage: msg => {
          const sc = msg.serverContent;
          if (sc) {
            for (const part of sc.modelTurn?.parts || []) {
              if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio')) {
                if (ws.readyState === 1) ws.send(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (sc.interrupted) send({ type: 'interrupted' });
            if (sc.inputTranscription?.text) { addLine(call, 'you', sc.inputTranscription.text); send({ type: 'caption', role: 'you', text: sc.inputTranscription.text }); }
            if (sc.outputTranscription?.text) { addLine(call, 'prospect', sc.outputTranscription.text); send({ type: 'caption', role: 'prospect', text: sc.outputTranscription.text }); }
            if (sc.turnComplete) send({ type: 'turn' });
          }
          if (msg.toolCall?.functionCalls?.some(f => f.name === 'hang_up')) {
            call.hungUpByProspect = true;
            send({ type: 'hangup' });
            setTimeout(() => finish('prospect_hung_up'), 2500); // let the last words play
          }
          if (msg.goAway) send({ type: 'warning', message: 'Call time limit is close' });
        },
        onerror: e => { send({ type: 'error', message: e?.message || 'Voice error' }); finish('error'); },
        onclose: () => finish('closed')
      });
    } catch (e) {
      send({ type: 'error', message: `Couldn't connect the call: ${e.message}` });
      return ws.close();
    }
    call.model = live.model;
    send({ type: 'connected', callId });

    ws.on('message', (data, isBinary) => {
      if (closed) return;
      if (isBinary) {
        if (call.startedAt && call.audioBytes + data.length <= MAX_AUDIO_BYTES) { call.audio.push(Buffer.from(data)); call.audioBytes += data.length; }
        live.session.sendRealtimeInput({ audio: { data: Buffer.from(data).toString('base64'), mimeType: 'audio/pcm;rate=16000' } });
        return;
      }
      let m; try { m = JSON.parse(data.toString()); } catch { return; }
      if (m.type === 'pickup') {
        call.startedAt = Date.now();
        live.session.sendRealtimeInput({ text: '[PHONE RINGS]' });
      }
      if (m.type === 'end') finish('caller_ended');
    });
    ws.on('close', () => finish('socket_closed'));
  });
}

// ── Feedback after the call ─────────────────────────────────────────────────
function feedbackPrompt(call) {
  const p = call.persona;
  const secs = call.startedAt ? Math.round(((call.endedAt || Date.now()) - call.startedAt) / 1000) : 0;
  const lines = call.transcript.map(t => `${t.role === 'you' ? 'CALLER' : 'PROSPECT'}: ${t.text.trim()}`).join('\n');
  return `You are a brutally honest sales and negotiation coach. The attached audio is the CALLER's microphone from a practice cold call (only their side; the prospect's words are in the transcript). The caller is a RevWise employee, a non-native English speaker who wants to become an elite negotiator. He asked to be "skinned": no compliment sandwiches, no soft language, call out every weakness, but be specific and useful.

CALL CONTEXT
Prospect: ${p.name}, ${p.role} at ${p.company} (${p.niche}). Difficulty: ${p.difficulty}.
Business case shown to caller: ${p.caseTitle}. ${p.caseBody}
Pitching: ${p.service}
Win condition: ${p.winCondition}
What would actually have won them: ${p.hidden?.whatWinsThem}
Call length: ${secs}s. Prospect hung up: ${call.hungUpByProspect ? 'yes' : 'no'}.

TRANSCRIPT (automatic, may contain errors)
${lines || '(empty)'}

Judge delivery from the AUDIO (confidence, hesitation, stutters, filler words like "um/uh/like/you know/basically", pace, tone, upspeak, monotone, energy) and content from the transcript.

Return ONLY JSON:
{
  "result": "win" | "lose" | "hung_up" | "stalled",
  "score": 0-100 (be stingy: 50 is average, 80+ is genuinely strong),
  "verdict": "2 blunt sentences on how this call actually went",
  "delivery": {
    "confidence": 1-10,
    "fillerWords": [{"word": "um", "count": 7}],
    "stutters": "what you heard, with timing if possible",
    "pace": "too fast / too slow / ok, with evidence",
    "tone": "how he came across"
  },
  "lines": [{"youSaid": "exact or near-exact line from the caller", "problem": "why it was weak", "better": "what an elite closer would have said instead"}],
  "negotiation": ["specific mistakes or wins: anchoring, discovery questions, handling objections, concessions, asking for the meeting, silence, listening"],
  "missed": ["opportunities he missed, tied to this prospect"],
  "vocabulary": [{"phrase": "stronger word or phrase to learn", "meaning": "plain meaning", "example": "sentence using it in a sales call"}],
  "drill": "one concrete exercise for the next call"
}
Give 4-8 items in "lines", 3-5 in "negotiation", 2-4 in "missed", 5 in "vocabulary".`;
}

function wavFrom(chunks, bytes) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(bytes, 40);
  return Buffer.concat([h, ...chunks]);
}

const running = new Map(); // callId -> promise

export function analyseCall(callId) {
  if (running.has(callId)) return running.get(callId);
  const call = calls.get(callId);
  const saved = getCall(callId);
  if (!call) {
    if (saved?.feedback) return Promise.resolve(saved.feedback);
    return Promise.reject(new Error('This call is no longer on the server (it restarted). The transcript is in History.'));
  }
  if (call.feedback) return Promise.resolve(call.feedback);
  const p = call.persona;
  const seconds = call.startedAt ? Math.round(((call.endedAt || Date.now()) - call.startedAt) / 1000) : 0;
  saveCall({ id: callId, at: call.startedAt || Date.now(), seconds, status: 'analysing', persona: publicView(p), transcript: call.transcript });

  const job = (async () => {
    const parts = [{ text: feedbackPrompt(call) }];
    if (call.audioBytes > 3200) parts.push({ inlineData: { mimeType: 'audio/wav', data: wavFrom(call.audio, call.audioBytes).toString('base64') } });
    const fb = await geminiJson(parts);
    const result = ['win', 'lose', 'hung_up', 'stalled'].includes(fb.result) ? fb.result : (call.hungUpByProspect ? 'hung_up' : 'stalled');
    fb.result = result;
    if (!call.logged) { addOutcome({ name: p.name, difficulty: p.difficulty, result, score: fb.score, isTimeWaster: p.isTimeWaster }); call.logged = true; }
    fb.reveal = p.isTimeWaster
      ? (result === 'win'
        ? 'Twist: this prospect was a secret time waster, built to be unclosable. You still got a yes.'
        : 'Twist: this prospect was a secret time waster (5% chance). Nobody could have closed them. Judge the skills, not the result.')
      : '';
    fb.transcript = call.transcript;
    call.feedback = fb;
    call.audio = []; // free memory
    saveCall({ id: callId, status: 'done', feedback: fb, error: null });
    return fb;
  })().catch(e => {
    saveCall({ id: callId, status: 'error', error: e.message });
    throw e;
  }).finally(() => running.delete(callId));
  running.set(callId, job);
  return job;
}
