# RevWise Call Trainer

TikTok-style cold-call trainer for RevWise. Swipe through endless prospects that Claude invents on the spot (easy, medium, hard). Tap **Call**, open Sesame, say "Load my persona", and Maya answers the phone as that prospect.

5% of prospects are secret time wasters: they sound normal but can't be closed. Neither you nor the feed can tell. It is revealed only after you log the outcome.

## Deploy on Railway (phone friendly)

1. railway.app → sign in with GitHub → **New Project** → **Deploy from GitHub repo** → pick this repo.
2. Open the service → **Variables** → add:
   - `ANTHROPIC_API_KEY`: from console.anthropic.com (API keys). Needs a few € of credit.
   - `TRAINER_ACCESS_CODE`: any password you choose. You type it in the app and when connecting Sesame.
   - `AUTH_SECRET`: any long random string (keeps Maya signed in across redeploys).
3. **Settings → Networking → Generate Domain**. That's your app URL.
4. Open the URL on your phone → enter the access code → swipe. Add it to your home screen for a full-screen app.

Optional: add a Railway volume mounted at `/app/data` so your stats survive redeploys.

## Connect Maya

Sesame → tap Maya → **Apps** → **Add custom app**
- Name: `RevWise Trainer`
- URL: `https://YOUR-DOMAIN/mcp`

Sign in with your access code. Maya gets four tools: `load_current_persona`, `new_random_persona`, `log_outcome`, `get_stats`.

## Using it

1. Swipe to a prospect, read the case, tap **Call**.
2. In Sesame, call Maya and say **"Load my persona"**. She answers in character.
3. Pitch. Say **"End call, how did I do?"** for feedback; she logs the result.

Voice only: "Give me a hard random prospect" works too.

If "Add custom app" isn't on your Sesame account yet, use **Copy manual prompt** on the call sheet and paste it to Maya (no hidden character sheet or time-waster twist in that mode).

## Settings

| Variable | Default | |
|---|---|---|
| `CLAUDE_MODEL` | `claude-sonnet-5-5` | Model that writes the prospects |
| `DATA_DIR` | `./data` | Where stats are saved |
| `BASE_URL` | auto (Railway domain) | Override public URL |
