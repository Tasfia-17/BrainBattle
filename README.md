# BrainBattle

A realtime AI-powered multiplayer quiz game show. Players join a room, answer AI-generated trivia questions simultaneously, and watch the live leaderboard update in real time. Built with Next.js, Portal (realtime infrastructure), a Node.js WebSocket game server, and OpenRouter for AI question generation.

---

## Features

- Host creates a room in seconds and shares a join link
- Players join anonymously, no account required
- AI generates fresh trivia questions every round via GPT-4o-mini
- Questions, scores, and leaderboard updates delivered live via Portal broadcast channels
- Emoji reactions float across the screen in real time
- Speed bonus: answer faster, score higher
- Streak multiplier for consecutive correct answers
- Elimination mode: one wrong answer and you are out
- Late joiners automatically catch up via Portal message history
- Host control panel shows live player count, answer progress, and game state
- Works on mobile and desktop

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| Realtime | Portal SDK (`@portalsdk/core`, `@portalsdk/react`) |
| Game server | Node.js, `ws` WebSocket library, TypeScript |
| AI questions | OpenRouter API (GPT-4o-mini) |
| Frontend deploy | Vercel |
| Server deploy | Railway |
| Font | VT323 (pixel/retro aesthetic) |

---

## Architecture

```
Browser (Vercel)
  |-- Portal SDK  -->  Portal channels (questions, leaderboard, reactions)
  |-- WebSocket   -->  Game Server (Railway)
                           |-- Portal REST API  -->  Portal channels
                           |-- OpenRouter API   -->  GPT-4o-mini questions
```

The game server is the single source of truth for game state. It drives the game loop and publishes all events to Portal channels. The frontend subscribes to those channels and renders state reactively. The WebSocket connection to the game server is used only for player join, answer submission, and reaction sends.

Portal channels per game room:

| Channel | Mode | Description |
|---|---|---|
| `game-{id}-questions` | broadcast | Server publishes questions and answer counts |
| `game-{id}-leaderboard` | broadcast | Server publishes scores, reveals, game-over |
| `game-{id}-reactions` | standard | Players send emoji reactions to each other |

---

## Local Development

### Requirements

- Node.js 18 or higher
- An [OpenRouter](https://openrouter.ai) API key
- A [Portal](https://useportal.co) project with a publishable key and secret key

### Setup

```bash
git clone https://github.com/Tasfia-17/BrainBattle.git
cd BrainBattle
npm install
cp .env.example .env
```

Fill in `.env`:

```
NEXT_PUBLIC_PORTAL_KEY=pk_your_portal_publishable_key
PORTAL_SECRET=sk_your_portal_secret_key
OPENROUTER_API_KEY=sk-or-v1-your_openrouter_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:8080
```

### Run locally

Open two terminals:

```bash
# Terminal 1: game server
npm run server

# Terminal 2: Next.js frontend
npm run dev
```

Open http://localhost:3000, click "HOST GAME", copy the room link, and open it in another tab or browser to join as a player.

---

## Deployment

### Deploy the game server to Railway

1. Create a new Railway project and connect this GitHub repo
2. Railway will detect the `railway.toml` and configure the build automatically
3. Set these environment variables in the Railway dashboard:

```
PORTAL_SECRET=sk_your_portal_secret_key
OPENROUTER_API_KEY=sk-or-v1-your_openrouter_key
NODE_ENV=production
```

4. Railway will assign a domain like `brainbattle-server.up.railway.app`
5. Note the domain, you will need it for the Vercel setup

### Deploy the frontend to Vercel

1. Import this repo at https://vercel.com/new
2. Vercel will detect Next.js automatically
3. Set these environment variables in the Vercel dashboard:

```
NEXT_PUBLIC_PORTAL_KEY=pk_your_portal_publishable_key
PORTAL_SECRET=sk_your_portal_secret_key
OPENROUTER_API_KEY=sk-or-v1-your_openrouter_key
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
NEXT_PUBLIC_WS_URL=wss://your-server.up.railway.app
```

4. Deploy

### Register allowed origins with Portal

Portal blocks browser connections from unregistered origins in production. Add your Vercel domain:

```bash
npm install -g @portalsdk/cli
portal login
portal origins add https://your-app.vercel.app --env <your-env-id>
```

Localhost is always allowed during development and does not need to be registered.

---

## Project Structure

```
BrainBattle/
|-- app/
|   |-- page.tsx                 Landing page
|   |-- layout.tsx               Root layout, wraps with PortalProvider
|   |-- globals.css              Global styles, pixel theme, animations
|   |-- join/
|   |   |-- page.tsx             Join page, pre-fills room code from ?room= param
|   |-- host/
|   |   |-- new/
|   |   |   |-- page.tsx         Create game room, set difficulty and question count
|   |   |-- [roomId]/
|   |       |-- page.tsx         Host control panel, live player list, start button
|   |-- game/
|   |   |-- [roomId]/
|   |       |-- page.tsx         Player game view, all phases
|   |-- api/
|       |-- generate-question/
|       |   |-- route.ts         REST endpoint for AI question generation
|       |-- portal-token/
|           |-- route.ts         Placeholder, anonymous mode is used
|-- components/
|   |-- ui/
|       |-- PortalProviderWrapper.tsx   Portal client setup
|       |-- GlassSurface.tsx            Glassmorphism card component
|-- hooks/
|   |-- use-game.ts              Portal subscriptions and WebSocket logic for players
|-- server/
|   |-- index.ts                 Node.js WebSocket game engine, Portal REST publisher
|-- types/
|   |-- game.ts                  Shared TypeScript types for all game entities
|-- lib/
|   |-- utils.ts                 Utility functions (cn helper)
|-- public/
|   |-- fonts/                   VT323 pixel font
|-- portal.config.ts             Portal channel configuration
|-- railway.toml                 Railway deployment config
|-- vercel.json                  Vercel deployment config
|-- .env.example                 Environment variable reference
```

---

## Game Flow

```
Host: /host/new           -->  Creates room, connects via WebSocket (role=host)
                               Server creates room, returns roomId

Host: /host/{roomId}      -->  Shares link, waits for players
                               Subscribes to Portal leaderboard channel

Player: /join?room={id}   -->  Enters name, submits room code
Player: /game/{roomId}    -->  Connects via WebSocket (role=player)
                               Subscribes to Portal questions + leaderboard channels

Host clicks START         -->  WebSocket message: start-game
                               Server publishes "starting" to Portal questions channel
                               3 second countdown, then game loop begins

Game loop (server):
  1. generateQuestion()   -->  OpenRouter API call, GPT-4o-mini
  2. portalPublish()      -->  questions channel: {type: "question", ...}
  3. Wait for timer       -->  timeLimit seconds
  4. revealAnswer()       -->  Score calculation, speed bonus
  5. portalPublish()      -->  leaderboard channel: {type: "reveal", ...}
  6. Wait 4 seconds       -->  Players see correct answer and scores
  7. portalPublish()      -->  leaderboard channel: {type: "leaderboard", ...}
  8. Wait 3 seconds       -->  Full leaderboard displayed
  9. Repeat from 1 or finishGame()

finishGame():
  portalPublish()         -->  leaderboard channel: {type: "game-over", ...}
  Room cleaned up after 10 minutes
```

---

## Environment Variables Reference

| Variable | Used by | Description |
|---|---|---|
| `NEXT_PUBLIC_PORTAL_KEY` | Frontend (Vercel) | Portal publishable key, safe in browser bundle |
| `PORTAL_SECRET` | Server (Railway) + Next.js API routes | Portal secret key, server-side only |
| `OPENROUTER_API_KEY` | Server (Railway) + Next.js API routes | OpenRouter key for AI question generation |
| `NEXT_PUBLIC_APP_URL` | Frontend (Vercel) | Your deployed app URL |
| `NEXT_PUBLIC_WS_URL` | Frontend (Vercel) | WebSocket URL for the Railway game server |
| `PORT` | Server (Railway) | Port for the game server, Railway sets this automatically |

---

## Portal Integration

BrainBattle uses Portal in anonymous mode. No sign-in is required. Portal mints a stable anonymous identity for each browser session automatically using just the publishable key.

The game server uses the Portal REST API with the secret key to publish game events to broadcast channels. The frontend uses the Portal React SDK to subscribe to those channels.

Key Portal features used:

- Broadcast channels for efficient server-to-all-players delivery
- Message history (1 message on questions channel) for late-joiner recovery
- Exponential backoff retry on server-side publish failures

---

## Scripts

```bash
npm run dev           # Start Next.js dev server
npm run build         # Build Next.js for production
npm run start         # Start Next.js production server
npm run server        # Start game server with tsx (development)
npm run server:build  # Compile game server to dist-server/
npm run server:start  # Start compiled game server (production)
npm run lint          # Run ESLint
```

---

## License

MIT
