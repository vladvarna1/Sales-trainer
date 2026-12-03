import express from 'express';
import cors from 'cors';
import path from 'path';
import oauth, { requireBearer } from './oauth.js';
import { handleMcp, recordOutcome, revealLine } from './mcp.js';
import { generatePersona, publicView, fallbackPrompt } from './personas.js';
import { setCurrent, getStats } from './store.js';
import { checkAccessCode, baseUrl } from './auth.js';

const app = express();
app.set('trust proxy', true);
app.use(cors({ exposedHeaders: ['Mcp-Session-Id', 'WWW-Authenticate'] }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/health', (req, res) => res.json({ ok: true, claudeKey: !!process.env.ANTHROPIC_API_KEY, accessCode: !!process.env.TRAINER_ACCESS_CODE }));

// OAuth + discovery for Sesame
app.use(oauth);

// MCP endpoint for Maya
app.post('/mcp', requireBearer, (req, res, next) => handleMcp(req, res).catch(next));
app.get('/mcp', requireBearer, (req, res) => res.status(405).set('Allow', 'POST').end());
app.delete('/mcp', requireBearer, (req, res) => res.status(405).set('Allow', 'POST').end());

// ── API for the swipe feed ──────────────────────────────────────────────────
const cache = new Map(); // id → full persona (with hidden sheet), last ~300
function remember(p) {
  cache.set(p.id, p);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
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
    console.error('persona error', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/select', requireCode, (req, res) => {
  const p = cache.get(req.body?.id);
  if (!p) return res.status(404).json({ error: 'That prospect expired, swipe to a new one' });
  setCurrent(p);
  res.json({ ok: true, fallbackPrompt: fallbackPrompt(p) });
});

app.post('/api/outcome', requireCode, (req, res) => {
  const result = ['win', 'lose', 'hung_up', 'stalled'].includes(req.body?.result) ? req.body.result : 'stalled';
  const p = recordOutcome(result, req.body?.notes);
  if (!p) return res.status(400).json({ error: 'No active call' });
  res.json({ ok: true, reveal: revealLine(p, result), stats: getStats() });
});

app.get('/api/stats', requireCode, (req, res) => res.json(getStats()));
app.get('/api/info', (req, res) => res.json({ mcpUrl: `${baseUrl(req)}/mcp` }));

// The app itself
app.use(express.static(path.join(process.cwd(), 'public')));

app.use((err, req, res, next) => {
  console.error(err);
  if (!res.headersSent) res.status(500).json({ error: 'Server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`RevWise trainer on :${PORT}`));
