// OAuth 2.1 for MCP: discovery metadata, dynamic client registration, PKCE.
// This is the flow Sesame (and Claude, ChatGPT, etc.) use for custom MCP apps.
import { Router } from 'express';
import crypto from 'crypto';
import { sign, verify, checkAccessCode, baseUrl, esc } from './auth.js';

const router = Router();
const DAY = 86400000;

function resourceMeta(req) {
  const base = baseUrl(req);
  return {
    resource: `${base}/mcp`,
    authorization_servers: [base],
    bearer_methods_supported: ['header'],
    resource_name: 'RevWise Sales Trainer'
  };
}

function serverMeta(req) {
  const base = baseUrl(req);
  return {
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    registration_endpoint: `${base}/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256', 'plain'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    scopes_supported: ['trainer']
  };
}

router.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'],
  (req, res) => res.json(resourceMeta(req)));
router.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp',
  '/.well-known/openid-configuration'], (req, res) => res.json(serverMeta(req)));

// Dynamic client registration: accept any client, the access code is the real gate.
router.post('/register', (req, res) => {
  const b = req.body || {};
  res.status(201).json({
    client_id: crypto.randomUUID(),
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: b.client_name || 'MCP client',
    redirect_uris: b.redirect_uris || [],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none'
  });
});

function consentPage(q, error = '') {
  const hidden = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope']
    .map(k => `<input type="hidden" name="${k}" value="${esc(q[k])}">`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect RevWise Trainer</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;background:#0b0b10;color:#f2f2f7;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px}
.c{background:#15151d;border:1px solid #2a2a38;border-radius:22px;padding:32px 26px;max-width:380px;width:100%;text-align:center}
h1{font-size:21px;margin:12px 0 6px}p{color:#9a9ab0;font-size:14px;line-height:1.5}
input[type=password]{width:100%;box-sizing:border-box;padding:14px;border-radius:12px;border:1px solid #2a2a38;background:#1d1d28;color:#fff;font-size:16px;margin:18px 0 12px}
button{width:100%;padding:15px;border:0;border-radius:14px;background:#6c5ce7;color:#fff;font-size:16px;font-weight:700}
.e{color:#ff7675;font-size:14px}</style></head><body><form class="c" method="POST" action="/authorize">
<div style="font-size:42px">📞</div><h1>Connect RevWise Trainer</h1>
<p>Lets Maya load the prospect you picked, play them on the call, and log how it went.</p>
${error ? `<div class="e">${esc(error)}</div>` : ''}
${hidden}<input type="password" name="access_code" placeholder="Your trainer access code" autofocus required>
<button>Connect</button></form></body></html>`;
}

router.get('/authorize', (req, res) => {
  if (!req.query.redirect_uri) return res.status(400).send('Missing redirect_uri');
  res.send(consentPage(req.query));
});

router.post('/authorize', (req, res) => {
  const q = req.body || {};
  if (!checkAccessCode(q.access_code)) return res.status(401).send(consentPage(q, 'Wrong access code'));
  let target;
  try { target = new URL(q.redirect_uri); } catch { return res.status(400).send('Bad redirect_uri'); }
  const code = sign({
    typ: 'code', cid: q.client_id, ru: q.redirect_uri,
    cc: q.code_challenge || null, ccm: q.code_challenge_method || 'plain',
    exp: Date.now() + 10 * 60000
  });
  target.searchParams.set('code', code);
  if (q.state) target.searchParams.set('state', q.state);
  res.redirect(302, target.toString());
});

function issueTokens(res) {
  res.json({
    access_token: sign({ typ: 'access', sub: 'trainer', exp: Date.now() + 30 * DAY }),
    token_type: 'Bearer',
    expires_in: 30 * 86400,
    refresh_token: sign({ typ: 'refresh', sub: 'trainer', exp: Date.now() + 365 * DAY }),
    scope: 'trainer'
  });
}

router.post('/token', (req, res) => {
  const b = req.body || {};
  if (b.grant_type === 'refresh_token') {
    if (!verify(b.refresh_token, 'refresh')) return res.status(400).json({ error: 'invalid_grant' });
    return issueTokens(res);
  }
  if (b.grant_type !== 'authorization_code') return res.status(400).json({ error: 'unsupported_grant_type' });
  const c = verify(b.code, 'code');
  if (!c) return res.status(400).json({ error: 'invalid_grant', error_description: 'Code expired or invalid' });
  if (b.redirect_uri && b.redirect_uri !== c.ru) return res.status(400).json({ error: 'invalid_grant' });
  if (c.cc) {
    if (!b.code_verifier) return res.status(400).json({ error: 'invalid_grant', error_description: 'Missing code_verifier' });
    const calc = c.ccm === 'S256'
      ? crypto.createHash('sha256').update(b.code_verifier).digest('base64url')
      : b.code_verifier;
    if (calc !== c.cc) return res.status(400).json({ error: 'invalid_grant', error_description: 'PKCE failed' });
  }
  issueTokens(res);
});

export function requireBearer(req, res, next) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ') && verify(h.slice(7), 'access')) return next();
  res.set('WWW-Authenticate',
    `Bearer resource_metadata="${baseUrl(req)}/.well-known/oauth-protected-resource"`);
  res.status(401).json({ error: 'unauthorized' });
}

export default router;
