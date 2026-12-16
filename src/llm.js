// Text generation: Claude if ANTHROPIC_API_KEY is set, otherwise Gemini (free tier).
import { GoogleGenAI } from '@google/genai';

const clients = {};
// version: undefined = SDK default (v1), or 'v1beta' for preview models.
export function geminiClient(version) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set in Railway variables');
  const key = version || 'default';
  clients[key] ??= new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    ...(version ? { apiVersion: version } : {}),
    ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}) // tests only
  });
  return clients[key];
}
export const API_VERSIONS = [undefined, 'v1beta'];

const GEMINI_TEXT_MODELS = [process.env.GEMINI_TEXT_MODEL, 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean);

function parseJson(text) {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e < 0) throw new Error('Model did not return JSON');
  return JSON.parse(text.slice(s, e + 1));
}

// Try each Gemini text model until one works (model names change over time).
export async function geminiJson(parts) {
  let lastErr;
  for (const model of GEMINI_TEXT_MODELS) for (const version of API_VERSIONS) {
    try {
      const res = await geminiClient(version).models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: { responseMimeType: 'application/json', temperature: 1 }
      });
      return parseJson(res.text || '');
    } catch (e) {
      lastErr = e;
      if (!/not found|404|not supported|unsupported/i.test(String(e.message))) break;
    }
  }
  throw lastErr;
}

export async function generateJson(prompt) {
  if (process.env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await client.messages.create({
      model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5',
      max_tokens: 2500,
      messages: [{ role: 'user', content: prompt }]
    });
    return parseJson(msg.content.map(b => b.text || '').join(''));
  }
  return geminiJson([{ text: prompt }]);
}
