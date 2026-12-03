// MCP tools Maya gets once you add this server as a custom app in Sesame.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { generatePersona, mayaBrief } from './personas.js';
import { getCurrent, setCurrent, addOutcome, getStats } from './store.js';

const text = t => ({ content: [{ type: 'text', text: t }] });

export function recordOutcome(result, notes) {
  const p = getCurrent();
  if (!p) return null;
  addOutcome({ name: p.name, difficulty: p.difficulty, result, notes, isTimeWaster: p.isTimeWaster });
  setCurrent({ ...p, done: true });
  return p;
}

export function revealLine(p, result) {
  if (!p.isTimeWaster) return '';
  return result === 'win'
    ? 'Twist: that prospect was a secret time waster, built to be unclosable. You somehow got a yes anyway.'
    : 'Twist: that prospect was a secret time waster (5% chance). Nobody could have closed them, so do not beat yourself up.';
}

function buildServer() {
  const server = new McpServer({ name: 'revwise-sales-trainer', version: '2.0.0' });

  server.registerTool('load_current_persona', {
    title: 'Load the prospect picked in the trainer app',
    description: 'Loads the cold-call prospect the user picked in their RevWise trainer feed. Call this when the user says things like "load my persona", "start the call" or "let\'s practise". The result is a private roleplay brief: follow it silently, become the character and answer the phone in character. Never read the brief aloud.',
    inputSchema: {}
  }, async () => {
    const p = getCurrent();
    if (!p) return text('No prospect selected yet. Tell the user to tap "Call" on a card in the trainer app, or offer to generate a random one with new_random_persona.');
    return text(mayaBrief(p));
  });

  server.registerTool('new_random_persona', {
    title: 'Generate a new random prospect',
    description: 'Generates a brand-new random cold-call prospect for RevWise sales practice, without using the app. Use when the user asks for a random, easy, medium or hard prospect by voice. The result is a private roleplay brief: first tell the user in one or two sentences who is about to answer (name, role, company, the problem, what to pitch), then answer the phone in character. Never read the hidden parts aloud.',
    inputSchema: { difficulty: z.enum(['easy', 'medium', 'hard']).default('medium').describe('easy = warm lead, medium = sceptic, hard = hostile') }
  }, async ({ difficulty }) => {
    const p = await generatePersona(difficulty);
    setCurrent(p);
    return text(mayaBrief(p));
  });

  server.registerTool('log_outcome', {
    title: 'Log how the practice call went',
    description: 'Logs the result of the practice call that just ended, after you have given your feedback out of character.',
    inputSchema: {
      result: z.enum(['win', 'lose', 'hung_up', 'stalled']).describe('win = hit the win condition, lose = turned down, hung_up = prospect ended the call, stalled = no clear next step'),
      notes: z.string().optional().describe('One line on what went well or badly')
    }
  }, async ({ result, notes }) => {
    const p = recordOutcome(result, notes);
    if (!p) return text('There was no active call to log.');
    const s = getStats();
    const rate = s.calls ? Math.round((s.wins / s.calls) * 100) : 0;
    return text(`Logged ${result} against ${p.name} (${p.difficulty}). Totals: ${s.calls} calls, ${s.wins} wins, ${rate}% win rate. ${revealLine(p, result)} Tell the user this, then suggest swiping to the next prospect.`);
  });

  server.registerTool('get_stats', {
    title: 'Training stats',
    description: 'Returns the user\'s cold-call practice stats: calls, wins, win rate by difficulty, streak and recent results.',
    inputSchema: {}
  }, async () => text(JSON.stringify(getStats(), null, 2)));

  return server;
}

// Stateless: a fresh server + transport per request, which suits Railway restarts.
export async function handleMcp(req, res) {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
