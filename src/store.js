// Tiny JSON-file store: the persona you picked in the feed + your call outcomes.
import fs from 'fs';
import path from 'path';

const DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
fs.mkdirSync(DIR, { recursive: true });
const FILE = path.join(DIR, 'store.json');

let state = { current: null, outcomes: [] };
try {
  state = { ...state, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
} catch { /* first run */ }

let timer;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => fs.writeFile(FILE, JSON.stringify(state), () => {}), 200);
}

export function setCurrent(persona) { state.current = persona; save(); }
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
