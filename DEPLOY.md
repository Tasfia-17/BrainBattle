# BrainBattle — Deployment Guide

AI-powered realtime quiz game show. Built with Next.js + Portal (realtime) + Railway (game server) + Vercel (frontend).

## Architecture

```
Browser (Next.js on Vercel)
  ├── Portal SDK  →  Portal channels (questions, leaderboard, reactions)
  └── WebSocket   →  Game Server (Railway)
                         └── Portal REST API  →  Portal channels
                         └── OpenRouter       →  GPT-4o-mini questions
```

- **Vercel** hosts the Next.js frontend (`app/`, `components/`, `hooks/`)
- **Railway** runs the WebSocket game engine (`server/index.ts`)
- **Portal** is the realtime layer — all game events (questions, scores, reactions) flow through Portal channels so every player sees them instantly
- **OpenRouter** generates AI trivia questions via GPT-4o-mini

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Copy env
cp .env.example .env
# Fill in your keys (already set if you ran setup)

# 3. Start game server (terminal 1)
npm run server

# 4. Start Next.js (terminal 2)
npm run dev
```

Open http://localhost:3000

---

## Environment Variables

| Variable | Where | Description |
|---|---|---|
| `NEXT_PUBLIC_PORTAL_KEY` | Vercel + local | Portal publishable key (`pk_...`) — safe in browser |
| `PORTAL_SECRET` | Railway + local | Portal secret key (`sk_...`) — server-side only, never commit |
| `OPENROUTER_API_KEY` | Railway + local | OpenRouter API key for AI questions |
| `NEXT_PUBLIC_APP_URL` | Vercel | Your Vercel deployment URL |
| `NEXT_PUBLIC_WS_URL` | Vercel | Railway game server WebSocket URL (`wss://...`) |
| `PORT` | Railway | Port for game server (Railway sets this automatically) |

---

## Deploy to Vercel

1. Push to GitHub
2. Import repo at https://vercel.com/new
3. Add environment variables in Vercel dashboard:
   ```
   NEXT_PUBLIC_PORTAL_KEY = pk_NdgxcxD06q1isUcczxes8dG6yF4NbpduR1PDCjZT69w
   PORTAL_SECRET          = sk_K80qZ05XEB2yJqochGz7UFabtkTMpbdpK6HWfukE2r0
   OPENROUTER_API_KEY     = sk-or-v1-...
   NEXT_PUBLIC_APP_URL    = https://your-app.vercel.app
   NEXT_PUBLIC_WS_URL     = wss://your-server.up.railway.app  ← set after Railway deploy
   ```
4. Deploy

---

## Deploy Game Server to Railway

1. Create new Railway project → "Deploy from GitHub repo"
2. Select this repo, set root to `/` (the `railway.toml` handles the rest)
3. Add environment variables in Railway dashboard:
   ```
   PORTAL_SECRET      = sk_K80qZ05XEB2yJqochGz7UFabtkTMpbdpK6HWfukE2r0
   OPENROUTER_API_KEY = sk-or-v1-...
   NODE_ENV           = production
   ```
4. Railway auto-assigns a domain like `brainbattle-server.up.railway.app`
5. Go back to Vercel and set:
   ```
   NEXT_PUBLIC_WS_URL = wss://brainbattle-server.up.railway.app
   ```

---

## Portal — Allowed Origins

**Important:** Portal blocks browser connections from unregistered origins in production.

You need to add your Vercel domain to Portal's allowed origins:

```bash
# Install Portal CLI
npm install -g @portalsdk/cli

# Login
portal login

# Add your production domain
portal origins add https://your-app.vercel.app --env <your-env-id>

# Also add staging if you have one
portal origins add https://your-staging.vercel.app --env <your-env-id>
```

Localhost (`http://localhost:3000`) is **always allowed** during development — no action needed.

---

## Portal Channels

| Channel | Mode | Publisher | Subscribers | History |
|---|---|---|---|---|
| `game-{id}-questions` | broadcast | Game server (REST) | All players | 1 (late-joiner recovery) |
| `game-{id}-leaderboard` | broadcast | Game server (REST) | All players + host | 10 |
| `game-{id}-reactions` | standard | Players | All players | none |

### Late-joiner recovery

Players who join mid-question automatically receive the current question from Portal's message history (`history: 1` on the questions channel). The `endsAt` timestamp in the question message is absolute epoch ms, so the timer displays correctly regardless of when the player joins.

---

## Portal Features Used

- **Channels** — broadcast for server→client game events, standard for player→player reactions
- **Anonymous mode** — no sign-in required, Portal mints a stable anonymous identity per browser session
- **Message history** — late joiners catch up on the current question and recent leaderboard state
- **Server-side publish** — game server publishes to channels via Portal REST API using `sk_` secret key

### What else Portal can do (not yet used)

- **Presence** — see which players are currently connected, with metadata (score, name)
- **In-app notifications / Inbox** — notify players when it's their turn, send game results
- **Live cursors** — show where other players are hovering (fun for lobby)
- **Direct messages** — private host→player messaging
- **Auth (identified users)** — persistent scores and profiles with JWT tokens

---

## Verify Portal is Live

```bash
# Listen on a test channel
portal listen hello-world --key pk_NdgxcxD06q1isUcczxes8dG6yF4NbpduR1PDCjZT69w

# In another terminal, publish a message
curl -X POST https://api.useportal.co/v1/channels/hello-world/messages \
  -H "Authorization: Bearer sk_K80qZ05XEB2yJqochGz7UFabtkTMpbdpK6HWfukE2r0" \
  -H "Content-Type: application/json" \
  -d '{"content":{"text":"Portal is live!"}}'
```

You should see the message appear in the listen terminal instantly.
