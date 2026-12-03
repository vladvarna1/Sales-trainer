// Tiny JSON-file store: the persona you picked in the feed + your call outcomes.
import fs from 'fs';
import path from 'path';

const DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
fs.mkdirSync(DIR, { recursive: true });
const FILE = path.join(DIR, 'store.json');

let state = { current: null, outcomes: [], history: [] };
try {
  state = { ...state, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
} catch { /* first run */ }

let timer;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => fs.writeFile(FILE, JSON.stringify(state), () => {}), 200);
}

export function setCurrent(persona) { state.current = persona; save(); }

// Call history: every call with its transcript and report, newest first.
export function saveCall(entry) {
  state.history ??= [];
  const i = state.history.findIndex(h => h.id === entry.id);
  if (i >= 0) state.history[i] = { ...state.history[i], ...entry };
  else state.history.unshift(entry);
  if (state.history.length > 150) state.history.length = 150;
  save();
}
export function getCall(id) { return (state.history || []).find(h => h.id === id) || null; }
export function listCalls() {
  return (state.history || []).map(h => ({
    id: h.id, at: h.at, status: h.status, persona: h.persona,
    result: h.feedback?.result, score: h.feedback?.score, seconds: h.seconds
  }));
}
export function getCurrent() { return state.current; }

export function addOutcome(o) {
  state.outcomes.push({ ...o, at: Date.now() });
  if (state.outcomes.length > 2000) state.outcomes.shift();
  save();
}

export function getStats() {
  const out = state.outcomes;
  const by = {};
  for (const d of ['easy', 'medium', 'hard']) {
    const rows = out.filter(o => o.difficulty === d);
    by[d] = { calls: rows.length, wins: rows.filter(o => o.result === 'win').length };
  }
  const today = new Date().toDateString();
  const days = [...new Set(out.map(o => new Date(o.at).toDateString()))];
  let streak = 0;
  for (let i = 0; ; i++) {
    const d = new Date(Date.now() - i * 86400000).toDateString();
    if (days.includes(d)) streak++;
    else if (i === 0 && d === today) continue;
    else break;
  }
  const scored = out.filter(o => typeof o.score === 'number');
  return {
    avgScore: scored.length ? Math.round(scored.reduce((a, o) => a + o.score, 0) / scored.length) : null,
    calls: out.length,
    wins: out.filter(o => o.result === 'win').length,
    wastersMet: out.filter(o => o.isTimeWaster).length,
    streak,
    byDifficulty: by,
    recent: out.slice(-8).reverse().map(o => ({
      name: o.name, difficulty: o.difficulty, result: o.result, score: o.score, isTimeWaster: o.isTimeWaster
    }))
  };
}
