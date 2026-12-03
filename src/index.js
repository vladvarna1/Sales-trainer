import express from 'express';
import http from 'http';
import path from 'path';
import { generatePersona, publicView } from './personas.js';
import { attachCallServer, analyseCall } from './call.js';
import { getStats, listCalls, getCall } from './store.js';
import { checkAccessCode } from './auth.js';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({
  ok: true,
  gemini: !!process.env.GEMINI_API_KEY,
  personas: process.env.ANTHROPIC_API_KEY ? 'claude' : 'gemini',
  accessCode: !!process.env.TRAINER_ACCESS_CODE
}));

const personas = new Map(); // id -> full persona (hidden sheet stays on the server)
function remember(p) {
  personas.set(p.id, p);
  if (personas.size > 300) personas.delete(personas.keys().next().value);
}

function requireCode(req, res, next) {
  if (checkAccessCode(req.get('x-access-code'))) return next();
  res.status(401).json({ error: 'Wrong access code' });
}

app.post('/api/login', (req, res) => res.json({ ok: checkAccessCode(req.body?.code) }));

app.get('/api/persona', requireCode, async (req, res) => {
  try {
    const p = await generatePersona(String(req.query.difficulty || 'easy'));
    remember(p);
    res.json(publicView(p));
  } catch (e) {
    console.error('persona error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// Call history and reports (reports are generated on the server when a call ends).
app.get('/api/calls', requireCode, (req, res) => res.json(listCalls()));
app.get('/api/calls/:id', requireCode, (req, res) => {
  const c = getCall(req.params.id);
  if (!c) return res.status(404).json({ error: 'Call not found' });
  res.json(c);
});
app.post('/api/calls/:id/retry', requireCode, async (req, res) => {
  try { res.json(await analyseCall(req.params.id)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/stats', requireCode, (req, res) => res.json(getStats()));

app.use(express.static(path.join(process.cwd(), 'public')));

const server = http.createServer(app);
attachCallServer(server, personas);
const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log(`RevWise call trainer on :${PORT}`));
