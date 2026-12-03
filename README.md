# RevWise Call Trainer

A private cold-call and negotiation simulator. Swipe through endless prospects, tap **Start call**, and talk to them live: different voices, accents and phone-line quality, and they can hang up on you. After every call, a coach listens back to your recording and gives you harsh, specific feedback: confidence, stutters, filler words, better lines, negotiation mistakes and vocabulary.

- **Easy:** genuinely needs RevWise. **Medium:** needs data and convincing. **Hard:** tough corporate buyer with a proper business case.
- 5% of prospects are secret time wasters, revealed only in the report.

## Setup (Railway)
Variables:
- `GEMINI_API_KEY`: free key from aistudio.google.com → Get API key
- `TRAINER_ACCESS_CODE`: your password
- `ANTHROPIC_API_KEY` (optional): Claude writes the prospects instead of Gemini

Settings → Networking → Generate Domain. Open it on your phone, add to home screen.

Optional: a volume mounted at `/app/data` keeps your stats across redeploys.

## Advanced
`GEMINI_LIVE_MODEL`, `GEMINI_TEXT_MODEL`, `CLAUDE_MODEL` override the models. The app tries current Gemini Live models in order and falls back automatically.
