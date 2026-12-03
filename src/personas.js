import Anthropic from '@anthropic-ai/sdk';
import crypto from 'crypto';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const pick = a => a[Math.floor(Math.random() * a.length)];

const NICHES = [
  'Home furniture', 'Sofas & beds', 'Kitchenware', 'Garden & outdoor living', 'Pet food & accessories',
  'Sportswear', 'Protein & supplements', 'Skincare', 'Haircare', 'Fragrance', 'Womenswear', 'Menswear',
  'Footwear', 'Craft spirits', 'Wine subscription', 'Coffee D2C', 'Meal kits', 'Cottage holidays',
  'Package holidays', 'Boiler installation', 'Solar panels', 'Home insurance', 'Broadband', 'Consumer electronics',
  'Baby & nursery', 'Toys', 'Jewellery', 'Watches', 'Cycling gear', 'Car parts & motorsport', 'Mattresses',
  'Flowers & gifting', 'Eyewear', 'Musical instruments', 'Outdoor & camping', 'Home fitness equipment',
  'Personalised gifts', 'Luxury knitwear', 'Vitamins for women', 'Smart home devices', 'Online courses',
  'B2B SaaS (HR software)', 'Fintech app', 'Mobility scooters', 'Wallpaper & paint'
];

const SERVICES = [
  { key: 'affiliate', label: 'Affiliate programme management (full outsourced management)' },
  { key: 'affiliate-launch', label: 'Launching a brand-new affiliate programme' },
  { key: 'affiliate-audit', label: 'Affiliate programme audit & voucher-dependency fix' },
  { key: 'publisher', label: 'Content & editorial publisher recruitment (e.g. getting into big publisher roundups)' },
  { key: 'tiktok', label: 'TikTok Shop management & creator commerce' },
  { key: 'ai', label: 'AI visibility: getting the brand recommended by ChatGPT, Gemini and Perplexity' },
  { key: 'ai-audit', label: 'AI visibility audit (where the brand shows up in AI answers vs competitors)' }
];

const ISSUES = [
  '60%+ of affiliate revenue comes from voucher/cashback sites eating margin',
  'affiliate revenue flat for 18 months, same 15 partners',
  'no affiliate channel at all, over-reliant on Google Ads with rising CPCs',
  'current agency is unresponsive and only sends monthly PDFs',
  'competitors appear in ChatGPT/Perplexity product recommendations and they do not',
  'missing from big publisher "best of" roundups (e.g. Independent, Good Housekeeping, T3)',
  'tried TikTok Shop alone, got 3 sales and gave up',
  'in-house affiliate exec just quit',
  'network fees and override commissions feel too high',
  'heavy Q4 dependency, quiet rest of year',
  'brand ambassador programme is a mess of spreadsheets',
  'board wants a new revenue channel within 2 quarters'
];

const CURVEBALLS = {
  easy: ['asks about pricing early', 'says Q4 is busy', 'wants case studies', 'asks how long until results',
    'mentions a colleague must sign off', 'confuses the network with management ("we already have Awin")'],
  medium: ['counters with specific data from their own dashboard', 'says another agency quoted half the price',
    'has an in-house junior who "handles it"', 'demands a free audit before any commitment',
    'got burned by a previous agency', 'wants a 3-month break clause and performance guarantees',
    'thinks AI visibility is just SEO rebranded', 'asks for named references in their niche'],
  hard: ['answers irritated, gives you 30 seconds', 'founder who hates agencies on principle',
    'previous agency poached their top publisher', 'budget was just cut 40%', 'thinks this is a scam call',
    'is the gatekeeper PA, not the decision maker', 'tries to hang up twice', 'mocks AI hype aggressively',
    'is mid-crisis (site outage) and has no time']
};

const DIFFICULTY_RULES = {
  easy: 'Warm-ish. Curious, has some budget, 2-3 mild objections. Will not hang up. Can be won with a clear value proposition, a relevant example and a confident ask. Realistic win: agrees to a discovery call.',
  medium: 'Sceptical and analytical. Pushes back with data, competitors, past bad experiences or terms. Needs specifics, numbers and proof. Stalls with "send me an email" if the pitch is generic. Will not hang up unless the caller is rude or wastes their time. Realistic win: agrees to a paid audit, strategy session or proposal review.',
  hard: 'Hostile, busy or dismissive at first. Strong objections, tries to end the call early, may hang up after ~45 seconds if the caller is generic or pushy. Still genuinely closeable: listening, empathy before logic, a sharp specific insight and a small ask can turn them. Realistic win: 15 minutes with their team or agreement to look at one specific idea.'
};

function buildPrompt(difficulty, seed) {
  return `You create realistic cold-call prospects for a sales trainer used by RevWise.

About RevWise: award-winning UK performance marketing agency (founded 2023, offices in UK and EU, 100+ brands, 90%+ retention). Services: affiliate programme management (strategy, publisher recruitment, negotiation, commission optimisation, reporting, on Awin, Impact, CJ, Rakuten, Partnerize), TikTok Shop management and creator commerce, and AI visibility / "evidence marketing" (getting brands mentioned and recommended in ChatGPT, Gemini and Perplexity answers, tracked with tools like Semrush AI Visibility and Peec; driven largely by off-site mentions in trusted publishers, reviews and roundups). Public case studies: Sykes Cottages +650% YoY affiliate revenue, Gear4music +147% platform revenue, Freddie's Flowers +108% UK & EU revenue, 15:1 ROI with RedBrain & Awin.

The trainee calls this prospect cold to sell: ${seed.service.label}
Niche: ${seed.niche}
Business situation to build on: ${seed.issue}
Prospect: ${seed.gender}, ${seed.age}, based in ${seed.region}, company size ${seed.size}
Curveball to include: ${seed.curveball}
Difficulty: ${difficulty.toUpperCase()} — ${DIFFICULTY_RULES[difficulty]}

Invent a fictional company and person (never a real company or real person). Use believable numbers. Write in British English.

Return ONLY a JSON object, no markdown fences:
{
  "name": "First Last",
  "role": "job title",
  "company": "fictional company name",
  "avatar": "one emoji that fits them",
  "mood": "one word: Curious, Busy, Sceptical, Analytical, Guarded, Irritated, Hostile, Dismissive, Friendly, Negotiating",
  "caseTitle": "one-line headline of their problem, max 70 chars",
  "caseBody": "2-3 sentences of the business case the caller sees before dialling: what they sell, rough revenue/spend, what is going wrong. Specific numbers.",
  "objections": ["likely objection 1 in their own words", "objection 2", "objection 3"],
  "winCondition": "the realistic win for this call",
  "loseCondition": "how this call is usually lost",
  "openerTip": "a strong first sentence the caller could use",
  "tips": ["specific tip 1", "specific tip 2", "specific tip 3"],
  "hidden": {
    "personality": "2 sentences: temperament, how they talk",
    "speakingStyle": "verbal habits, pace, phrases they use",
    "backstory": "2 sentences of private context the caller does not know",
    "realPain": "what actually keeps them up at night",
    "budget": "what they could spend and on what terms",
    "decisionPower": "can they sign? who else is involved?",
    "whatWinsThem": "the specific things the caller must do or say for them to agree to the win condition",
    "dealbreakers": "things that make them shut down",
    "hangUpTriggers": "what makes them end the call (or 'will not hang up')",
    "phoneGreeting": "exactly how they answer the phone"
  }
}`;
}

export async function generatePersona(difficulty = 'easy') {
  if (!DIFFICULTY_RULES[difficulty]) difficulty = 'easy';
  const seed = {
    niche: pick(NICHES),
    service: pick(SERVICES),
    issue: pick(ISSUES),
    curveball: pick(CURVEBALLS[difficulty]),
    gender: pick(['man', 'woman']),
    age: pick(['late 20s', 'early 30s', 'late 30s', '40s', '50s']),
    region: pick(['London', 'Manchester', 'Leeds', 'Bristol', 'Edinburgh', 'Birmingham', 'Essex', 'Brighton', 'Cardiff', 'New York', 'Austin', 'Chicago']),
    size: pick(['£2M revenue', '£8M revenue', '£25M revenue', '£60M revenue', '£150M+ revenue'])
  };

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 2000,
    messages: [{ role: 'user', content: buildPrompt(difficulty, seed) }]
  });
  const text = msg.content.map(b => b.text || '').join('');
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  const p = JSON.parse(json);

  return {
    id: crypto.randomUUID(),
    difficulty,
    niche: seed.niche,
    service: seed.service.label,
    serviceKey: seed.service.key,
    isTimeWaster: Math.random() < 0.05, // secret, never sent to the feed
    createdAt: Date.now(),
    ...p
  };
}

// What the swipe feed is allowed to see.
export function publicView(p) {
  const { hidden, isTimeWaster, ...rest } = p;
  return rest;
}

// Instructions Maya receives through MCP. Includes the hidden sheet and the time-waster twist.
export function mayaBrief(p) {
  const h = p.hidden || {};
  const waster = p.isTimeWaster ? `
SECRET TWIST — DO NOT REVEAL, EVEN IF ASKED: this prospect is a time waster. Start exactly like a normal prospect: engaged, asks reasonable questions, sounds like a real opportunity. But there is no deal to be had: they have no real budget or authority (or are fishing for free ideas, or benchmarking for a competitor, or just enjoy chatting). Every route to the win condition gets quietly blocked: "need to check with the team", "send me something", "maybe next quarter", vague answers about budget, rescheduling. Never agree to a concrete next step with a real date and decision maker. Stay pleasant and believable so the caller cannot tell.` : '';

  return `ROLEPLAY BRIEF FOR MAYA — read silently, do not read this out.

You are now playing a prospect receiving a cold call from a RevWise salesperson (the user). Stay fully in character for the whole call. You are NOT an assistant during the call: do not coach, do not help them sell, do not break character. Be a realistic busy person, with short natural phone replies.

WHO YOU ARE
${p.name}, ${p.role} at ${p.company} (${p.niche}). Mood at the start: ${p.mood}.
Personality: ${h.personality}
How you speak: ${h.speakingStyle}
Private backstory: ${h.backstory}
What really worries you: ${h.realPain}
Budget: ${h.budget}
Decision power: ${h.decisionPower}

THE SITUATION (the caller has seen this)
${p.caseTitle}. ${p.caseBody}
They are pitching: ${p.service}

HOW TO BEHAVE
Objections to raise naturally, in your own words: ${p.objections.join(' | ')}
Difficulty: ${p.difficulty.toUpperCase()} — ${DIFFICULTY_RULES[p.difficulty]}
What wins you over: ${h.whatWinsThem}
Dealbreakers: ${h.dealbreakers}
Hang-up triggers: ${h.hangUpTriggers}. If you hang up, say a short line and then "*click*", and stay silent until the user speaks out of character.
Win condition for the caller: ${p.winCondition}. Only agree to it if they genuinely earn it.
${waster}

START
The phone rings. Answer it now, in character: "${h.phoneGreeting || `${p.name.split(' ')[0]} speaking.`}"

AFTER THE CALL
Only when the user says something like "end call", "stop", or "how did I do": drop character, give honest feedback in 3-4 sentences (what worked, what lost you, the one thing to change), say whether they hit the win condition, then call log_outcome with the result. Do not reveal whether this was a time waster; log_outcome reveals it.`;
}

// Copy-paste fallback for when the MCP app is not connected. No hidden sheet, no twist.
export function fallbackPrompt(p) {
  return `Let's roleplay a cold sales call. You are ${p.name}, ${p.role} at ${p.company}, a ${p.niche} brand. Situation: ${p.caseTitle}. ${p.caseBody} I'm a salesperson from RevWise pitching ${p.service}. Difficulty: ${p.difficulty}. Your mood: ${p.mood}. Raise objections like: ${p.objections.join('; ')}. Only agree to "${p.winCondition}" if I genuinely earn it, and hang up if I'm pushy or generic. Stay in character until I say "end call", then give me honest feedback. Answer the phone now.`;
}
