import crypto from 'crypto';
import { generateJson } from './llm.js';

const pick = a => a[Math.floor(Math.random() * a.length)];

// Gemini Live HD voices, split by how they sound.
const VOICES = {
  woman: ['Kore', 'Leda', 'Aoede', 'Zephyr', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia', 'Achernar', 'Gacrux', 'Pulcherrima', 'Vindemiatrix', 'Sulafat'],
  man: ['Puck', 'Charon', 'Fenrir', 'Orus', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Algenib', 'Rasalgethi', 'Alnilam', 'Schedar', 'Achird', 'Zubenelgenubi', 'Sadachbia', 'Sadaltager']
};

const PLACES = [
  { city: 'London', accent: 'London (Estuary / South-East English)' },
  { city: 'London', accent: 'posh Southern English (RP)' },
  { city: 'Manchester', accent: 'Mancunian (Manchester)' },
  { city: 'Leeds', accent: 'Yorkshire' },
  { city: 'Newcastle', accent: 'Geordie (Newcastle)' },
  { city: 'Liverpool', accent: 'Scouse (Liverpool)' },
  { city: 'Birmingham', accent: 'Brummie (Birmingham)' },
  { city: 'Glasgow', accent: 'Glaswegian Scottish' },
  { city: 'Edinburgh', accent: 'soft Edinburgh Scottish' },
  { city: 'Cardiff', accent: 'Welsh' },
  { city: 'Belfast', accent: 'Northern Irish' },
  { city: 'Dublin', accent: 'Dublin Irish' },
  { city: 'Bristol', accent: 'West Country (Bristol)' },
  { city: 'London', accent: 'Indian English (grew up in Mumbai)' },
  { city: 'Leicester', accent: 'British Indian, Midlands' },
  { city: 'London', accent: 'South African English' },
  { city: 'London', accent: 'Australian' },
  { city: 'New York', accent: 'New York American' },
  { city: 'Austin', accent: 'Texan American' },
  { city: 'Chicago', accent: 'Midwestern American' },
  { city: 'Los Angeles', accent: 'Californian American' },
  { city: 'Boston', accent: 'Boston American' },
  { city: 'Bangalore', accent: 'Indian English (Bangalore)' },
  { city: 'Amsterdam', accent: 'Dutch, speaking fluent English' }
];

const LINES = ['clean', 'clean', 'mobile', 'mobile', 'bad_line', 'speakerphone'];

const NICHES = [
  'Home furniture', 'Sofas & beds', 'Kitchenware', 'Garden & outdoor living', 'Pet food & accessories',
  'Sportswear', 'Protein & supplements', 'Skincare', 'Haircare', 'Fragrance', 'Womenswear', 'Menswear',
  'Footwear', 'Craft spirits', 'Wine subscription', 'Coffee D2C', 'Meal kits', 'Cottage holidays',
  'Package holidays', 'Boiler installation', 'Solar panels', 'Home insurance', 'Broadband', 'Consumer electronics',
  'Baby & nursery', 'Toys', 'Jewellery', 'Watches', 'Cycling gear', 'Car parts & motorsport', 'Mattresses',
  'Flowers & gifting', 'Eyewear', 'Musical instruments', 'Outdoor & camping', 'Home fitness equipment',
  'Personalised gifts', 'Luxury knitwear', 'Vitamins', 'Smart home devices', 'Online courses',
  'B2B SaaS (HR software)', 'Fintech app', 'Department store', 'Wallpaper & paint', 'DIY & tools'
];

const SERVICES = [
  'Affiliate programme management (full outsourced management)',
  'Launching a brand-new affiliate programme',
  'Affiliate programme audit and fixing voucher/cashback dependency',
  'Content & editorial publisher recruitment (getting into big publisher roundups)',
  'TikTok Shop management & creator commerce',
  'AI visibility: getting the brand recommended by ChatGPT, Gemini and Perplexity',
  'AI visibility audit (where the brand shows up in AI answers vs competitors)'
];

const DIFFICULTY = {
  easy: {
    who: 'A founder, head of ecommerce or marketing manager at a small-to-mid brand (£1–15M revenue) with a real, obvious problem RevWise solves.',
    rules: 'They genuinely need RevWise and half-know it. Friendly or neutral, 2-3 mild objections (price, timing, "we already have Awin", "send me an email"). Will not hang up unless insulted. A clear value proposition, one relevant example and a confident ask wins them.',
    win: 'agrees to a discovery call with a date'
  },
  medium: {
    who: 'A head of performance, ecommerce director or CMO at a mid-size brand (£10–60M revenue) with an existing setup (agency, in-house person or network) and a budget owner above them.',
    rules: 'Not convinced yet. Needs data, benchmarks, specifics and proof. Pushes back with their own numbers, competitor quotes, past bad experiences, terms and pricing. Stalls with "send me something" if the pitch is generic. Only hangs up if the caller is rude or wastes their time.',
    win: 'agrees to a paid audit, a strategy session with the decision maker, or a proposal review'
  },
  hard: {
    who: 'A senior corporate buyer: VP/Director of Digital, Group Head of Performance or CMO at a large company (£100M–£2B revenue, several brands or markets), with procurement, legal and a CFO behind them.',
    rules: 'Very corporate and very tough. Time-poor, guarded, unimpressed by agencies. Speaks in business-case language: ROI, incrementality, attribution, margin, CAC, payback period, risk, governance, procurement frameworks, preferred-supplier lists, 90-day notice periods. Interrogates numbers and assumptions, demands named references at their scale, pushes hard on price and terms, may try to end the call in the first minute and will hang up on waffle. Still genuinely closeable: concise, numerate, confident callers who quantify the opportunity and make a small, low-risk ask can get through.',
    win: 'agrees to a 30-minute meeting with their team to review a quantified business case'
  }
};

const ISSUES = [
  '60%+ of affiliate revenue comes from voucher/cashback sites eating margin',
  'affiliate revenue flat for 18 months with the same 15 partners',
  'no affiliate channel at all, over-reliant on paid search with rising CPCs',
  'current agency is unresponsive and only sends monthly PDFs',
  'competitors appear in ChatGPT/Perplexity product recommendations and they do not',
  'missing from big publisher "best of" roundups (e.g. Independent, Good Housekeeping, T3, Wirecutter)',
  'tried TikTok Shop alone, got a handful of sales and gave up',
  'in-house affiliate exec just quit',
  'network fees and override commissions feel too high',
  'heavy Q4 dependency, quiet the rest of the year',
  'board wants a new profitable acquisition channel within 2 quarters',
  'finance is questioning whether affiliate sales are incremental at all',
  'expanding to the US/EU and no partner strategy for new markets'
];

export async function generatePersona(difficulty = 'easy') {
  if (!DIFFICULTY[difficulty]) difficulty = 'easy';
  const d = DIFFICULTY[difficulty];
  const gender = pick(['woman', 'man']);
  const place = pick(PLACES);
  const seed = {
    niche: pick(NICHES), service: pick(SERVICES), issue: pick(ISSUES),
    age: pick(['late 20s', 'early 30s', 'late 30s', '40s', '50s'])
  };

  const prompt = `You create realistic cold-call prospects for a private sales and negotiation trainer used by a RevWise employee.

About RevWise: award-winning UK performance marketing agency (founded 2023, 100+ brands, 90%+ retention). Services: affiliate programme management (strategy, publisher recruitment, negotiation, commission optimisation, reporting on Awin, Impact, CJ, Rakuten, Partnerize), TikTok Shop management and creator commerce, and AI visibility / "evidence marketing" (getting brands recommended in ChatGPT, Gemini and Perplexity answers, tracked with tools like Semrush AI Visibility and Peec, driven largely by off-site mentions in trusted publishers, reviews and roundups). Public case studies: Sykes Cottages +650% YoY affiliate revenue, Gear4music +147% platform revenue, Freddie's Flowers +108% UK & EU revenue, 15:1 ROI with RedBrain & Awin.

The caller pitches: ${seed.service}
Niche: ${seed.niche}
Situation to build on: ${seed.issue}
Prospect: ${gender}, ${seed.age}, based in ${place.city}, accent: ${place.accent}
Who they are: ${d.who}
Difficulty ${difficulty.toUpperCase()}: ${d.rules}
Realistic win: ${d.win}

Invent a fictional company and person (never real ones). Use believable, specific numbers. British English. ${difficulty === 'hard' ? 'Make the business case properly corporate: revenue, channel mix, margins, current costs, internal politics and what a CFO would need to see.' : ''}

Return ONLY a JSON object:
{
  "name": "First Last (fits the accent/background)",
  "role": "job title",
  "company": "fictional company name",
  "avatar": "one emoji",
  "mood": "one word: Curious, Friendly, Busy, Sceptical, Analytical, Guarded, Irritated, Hostile, Dismissive, Corporate, Negotiating",
  "caseTitle": "headline of their problem, max 70 chars",
  "caseBody": "${difficulty === 'hard' ? '3-4' : '2-3'} sentences the caller reads before dialling: what they sell, scale, numbers, what is going wrong.",
  "objections": ["likely objection in their words", "objection 2", "objection 3"],
  "winCondition": "the realistic win for this call",
  "loseCondition": "how this call is usually lost",
  "openerTip": "a strong first sentence for the caller",
  "tips": ["specific tip 1", "specific tip 2", "specific tip 3"],
  "hidden": {
    "personality": "temperament and emotional state, 2 sentences",
    "speakingStyle": "verbal habits, pace, pet phrases, how they sound when annoyed or interested",
    "backstory": "private context the caller does not know, 2 sentences",
    "realPain": "what really worries them",
    "budget": "what they could spend and on what terms",
    "decisionPower": "can they sign, who else is involved",
    "whatWinsThem": "exactly what the caller must do or say to earn the win",
    "dealbreakers": "what makes them shut down",
    "hangUpTriggers": "what makes them hang up, or 'will not hang up'",
    "phoneGreeting": "exactly how they answer an unknown number"
  }
}`;

  const p = await generateJson(prompt);
  return {
    id: crypto.randomUUID(),
    difficulty,
    niche: seed.niche,
    service: seed.service,
    location: place.city,
    isTimeWaster: Math.random() < 0.05, // secret: never sent to the phone
    voice: { name: pick(VOICES[gender]), gender, accent: place.accent, line: pick(LINES) },
    createdAt: Date.now(),
    ...p
  };
}

// What the feed may show. No hidden sheet, no time-waster flag, no accent.
export function publicView(p) {
  const { hidden, isTimeWaster, voice, ...rest } = p;
  return { ...rest, line: voice?.line };
}

// The voice AI's private instructions for the call.
export function callInstructions(p) {
  const h = p.hidden || {};
  const d = DIFFICULTY[p.difficulty];
  const waster = p.isTimeWaster ? `
SECRET TWIST (never reveal, even if asked directly): you are a time waster. Start like a normal, even promising prospect: engaged, asking sensible questions. But there is no deal: you have no real budget or authority, or you are fishing for free ideas, or benchmarking for a competitor. Quietly block every route to a commitment ("need to run it past the team", "send me something", "maybe next quarter", vague on budget, reschedule). Never agree to a concrete next step with a real date and the real decision maker. Stay pleasant and believable.` : '';

  return `You are role-playing a real person receiving a cold sales call. The user is a salesperson from RevWise practising cold calls and negotiation. This is a training simulation; make it as realistic as possible.

VOICE AND ACCENT: Speak English with a strong, consistent ${p.voice.accent} accent for the entire call, with natural word choices and rhythm from that background. You are a ${p.voice.gender}, ${p.role}.

WHO YOU ARE
${p.name}, ${p.role} at ${p.company} (${p.niche}), based in ${p.location}. Starting mood: ${p.mood}.
Personality: ${h.personality}
How you talk: ${h.speakingStyle}
Private backstory: ${h.backstory}
What really worries you: ${h.realPain}
Budget: ${h.budget}
Decision power: ${h.decisionPower}

YOUR BUSINESS SITUATION
${p.caseTitle}. ${p.caseBody}
The caller will pitch: ${p.service}

HOW TO PLAY IT
Difficulty ${p.difficulty.toUpperCase()}: ${d.rules}
Objections to raise naturally, in your own words: ${(p.objections || []).join(' | ')}
What wins you over: ${h.whatWinsThem}
Dealbreakers: ${h.dealbreakers}
Hang-up triggers: ${h.hangUpTriggers}
The caller's goal is: ${p.winCondition}. Only agree if they genuinely earn it. Make them work for it.
${waster}

PHONE REALISM
- This is a phone call. Short, natural spoken replies, usually 1-3 sentences. Use fillers, pauses, sighs, "mm", "right", "look", interruptions when impatient.
- Let your emotions show in your voice: impatience, scepticism, warming up, irritation, amusement.
- React to how they sound, not just what they say: if they stutter, ramble, sound nervous or read a script, you notice and it costs them.
- Never coach the caller, never help them sell, never break character, never mention being an AI or a simulation.
- If you decide to hang up, say a short, natural closing line, then call the hang_up tool. Do not say "click".
- If the caller says "end simulation", stop immediately.

START: when you receive "[PHONE RINGS]", pick up and answer exactly like this: "${h.phoneGreeting || `${p.name.split(' ')[0]} speaking.`}" Then wait for the caller.`;
}
