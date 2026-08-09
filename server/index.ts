/**
 * BrainBattle — Game Engine Server
 *
 * - Accepts host/player/host-reconnect WebSocket connections
 * - Manages in-memory game state
 * - Calls OpenRouter for AI questions
 * - Publishes all game events to Portal channels:
 *     game-{id}-questions    question broadcast + answer count
 *     game-{id}-leaderboard  scores, reveal, game-over
 *     game-{id}-reactions    emoji reactions
 */

import { WebSocketServer, WebSocket } from 'ws'
import http from 'http'
import { randomUUID } from 'crypto'
import dotenv from 'dotenv'
import type {
  GameRoom, Player, Question, GameSettings,
  AnswerMessage,
} from '../types/game'
import { DEFAULT_SETTINGS } from '../types/game'

dotenv.config()

const PORT = parseInt(process.env.PORT || '8080', 10)
const PORTAL_SECRET = process.env.PORTAL_SECRET
const PORTAL_API = 'https://api.useportal.co/v1'
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY

// ---------------------------------------------------------------------------
// Portal publish — with exponential-backoff retry
// ---------------------------------------------------------------------------
async function portalPublish(
  channelId: string,
  content: Record<string, unknown>,
  attempt = 1,
): Promise<void> {
  if (!PORTAL_SECRET) return
  try {
    const res = await fetch(`${PORTAL_API}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${PORTAL_SECRET}`,
      },
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok && attempt < 3) {
      const delay = attempt * 500
      console.warn(`[Portal] publish ${channelId} HTTP ${res.status} — retry in ${delay}ms`)
      await new Promise(r => setTimeout(r, delay))
      return portalPublish(channelId, content, attempt + 1)
    }
    if (!res.ok) {
      console.error(`[Portal] publish ${channelId} failed after ${attempt} attempts: HTTP ${res.status}`)
    }
  } catch (e) {
    if (attempt < 3) {
      const delay = attempt * 500
      console.warn(`[Portal] publish ${channelId} error — retry in ${delay}ms:`, (e as Error).message)
      await new Promise(r => setTimeout(r, delay))
      return portalPublish(channelId, content, attempt + 1)
    }
    console.error(`[Portal] publish ${channelId} failed after ${attempt} attempts:`, e)
  }
}

// ---------------------------------------------------------------------------
// AI question generation
// ---------------------------------------------------------------------------
async function generateQuestion(settings: GameSettings, previousTopics: string[]): Promise<Question> {
  const category = settings.categories[Math.floor(Math.random() * settings.categories.length)]
  const difficulty =
    settings.difficulty === 'mixed'
      ? (['easy', 'medium', 'hard'] as const)[Math.floor(Math.random() * 3)]
      : settings.difficulty
  const avoidClause = previousTopics.length
    ? `Do NOT repeat these topics: ${previousTopics.slice(-5).join(', ')}.`
    : ''

  const prompt = `You are the AI host of BrainBattle, a fast-paced realtime quiz game show.
Generate ONE trivia question. Return ONLY valid JSON, no markdown fences.
Category: ${category}. Difficulty: ${difficulty}. ${avoidClause}
JSON shape: {"text":"...?","options":["A","B","C","D"],"correctIndex":0,"category":"${category}","difficulty":"${difficulty}","timeLimit":20,"hostComment":"short witty comment max 12 words"}`

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'https://brainbattle.vercel.app',
      'X-Title': 'BrainBattle',
    },
    body: JSON.stringify({
      model: 'openai/gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.9,
      max_tokens: 350,
    }),
  })

  const data = await res.json()
  const raw = (data.choices?.[0]?.message?.content ?? '').trim()
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim()
  const parsed = JSON.parse(cleaned)

  return {
    id: randomUUID(),
    text: parsed.text,
    options: parsed.options,
    correctIndex: Math.min(3, Math.max(0, Number(parsed.correctIndex))),
    category: parsed.category || category,
    difficulty: parsed.difficulty || difficulty,
    timeLimit: parsed.timeLimit || 20,
    hostComment: parsed.hostComment,
  }
}

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------
const rooms = new Map<string, GameRoom>()
const topicHistory = new Map<string, string[]>()
// Track live host WebSockets per room so host-reconnect can re-attach
const hostSockets = new Map<string, WebSocket>()

function createRoom(hostId: string, settings: Partial<GameSettings> = {}): GameRoom {
  const id = Math.random().toString(36).substring(2, 8).toUpperCase()
  const room: GameRoom = {
    id,
    hostId,
    phase: 'lobby',
    players: new Map(),
    currentQuestion: null,
    questionNumber: 0,
    totalQuestions: settings.totalQuestions ?? DEFAULT_SETTINGS.totalQuestions,
    answers: new Map(),
    settings: { ...DEFAULT_SETTINGS, ...settings },
    createdAt: Date.now(),
  }
  rooms.set(id, room)
  console.log(`[Room ${id}] Created by ${hostId}`)
  return room
}

function getLeaderboard(room: GameRoom): Player[] {
  return Array.from(room.players.values())
    .sort((a, b) => b.score - a.score)
    .map((p, i) => ({ ...p, rank: i + 1 }))
}

// ---------------------------------------------------------------------------
// Game loop
// ---------------------------------------------------------------------------
async function runQuestion(room: GameRoom): Promise<void> {
  room.questionNumber++
  room.answers.clear()
  room.phase = 'question'

  const topics = topicHistory.get(room.id) ?? []
  let question: Question
  try {
    question = await generateQuestion(room.settings, topics)
  } catch (e) {
    console.error(`[Room ${room.id}] AI failed, using fallback:`, e)
    question = {
      id: randomUUID(),
      text: 'What is 2 + 2?',
      options: ['3', '4', '5', '6'],
      correctIndex: 1,
      category: 'Math',
      difficulty: 'easy',
      timeLimit: 20,
      hostComment: 'Even the AI needs a coffee break!',
    }
  }

  room.currentQuestion = question
  topicHistory.set(room.id, [...topics, question.category])

  const endsAt = Date.now() + question.timeLimit * 1000
  const qMsg = {
    type: 'question' as const,
    question,
    questionNumber: room.questionNumber,
    totalQuestions: room.totalQuestions,
    endsAt,
  }

  console.log(`[Room ${room.id}] Q${room.questionNumber}: ${question.text}`)
  await portalPublish(`game-${room.id}-questions`, qMsg as unknown as Record<string, unknown>)

  await new Promise(r => setTimeout(r, question.timeLimit * 1000 + 500))
  await revealAnswer(room, question)
}

async function revealAnswer(room: GameRoom, question: Question): Promise<void> {
  room.phase = 'reveal'

  let fastest: Player | null = null
  let fastestTime = Infinity

  for (const [key, answer] of room.answers.entries()) {
    if (!key.startsWith(question.id)) continue
    const player = room.players.get(answer.playerId)
    if (!player || player.eliminated) continue

    const correct = answer.answerIndex === question.correctIndex
    if (correct) {
      const speedBonus = Math.max(0, Math.floor(
        (question.timeLimit * 1000 - (answer.answeredAt % (question.timeLimit * 1000))) / (question.timeLimit * 10)
      ))
      player.score += 500 + speedBonus
      player.streak++
      player.lastCorrect = true
      if (answer.answeredAt < fastestTime) { fastestTime = answer.answeredAt; fastest = player }
    } else {
      player.streak = 0
      player.lastCorrect = false
      if (room.settings.eliminateAfterWrong) player.eliminated = true
    }
  }

  const leaderboard = getLeaderboard(room)
  const revealMsg = {
    type: 'reveal' as const,
    players: leaderboard,
    correctIndex: question.correctIndex,
    fastestPlayer: fastest?.name,
    commentary: question.hostComment,
    questionId: question.id,
  }
  await portalPublish(`game-${room.id}-leaderboard`, revealMsg as unknown as Record<string, unknown>)

  await new Promise(r => setTimeout(r, 4000))

  if (room.questionNumber >= room.totalQuestions) {
    await finishGame(room)
  } else {
    await portalPublish(`game-${room.id}-leaderboard`, { type: 'leaderboard', players: leaderboard })
    await new Promise(r => setTimeout(r, 3000))
    await runQuestion(room)
  }
}

async function finishGame(room: GameRoom): Promise<void> {
  room.phase = 'finished'
  const leaderboard = getLeaderboard(room)
  await portalPublish(`game-${room.id}-leaderboard`, {
    type: 'game-over',
    players: leaderboard,
    commentary: `Game over! ${leaderboard[0]?.name ?? 'Nobody'} wins with ${leaderboard[0]?.score ?? 0} points!`,
  })
  console.log(`[Room ${room.id}] Finished. Winner: ${leaderboard[0]?.name}`)
  // Clean up room after 10 minutes
  setTimeout(() => {
    rooms.delete(room.id)
    topicHistory.delete(room.id)
    hostSockets.delete(room.id)
  }, 10 * 60 * 1000)
}

// ---------------------------------------------------------------------------
// WebSocket server
// ---------------------------------------------------------------------------
const httpServer = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ service: 'BrainBattle game engine', rooms: rooms.size }))
})

const wss = new WebSocketServer({ server: httpServer })

wss.on('connection', (ws: WebSocket, req) => {
  const url = new URL(req.url || '', `http://localhost:${PORT}`)
  const role = url.searchParams.get('role') || 'player'
  const roomId = url.searchParams.get('room') || ''
  const playerId = url.searchParams.get('player') || randomUUID()
  const playerName = decodeURIComponent(url.searchParams.get('name') || 'Player')

  // ── HOST — create new room ─────────────────────────────────────────────
  if (role === 'host') {
    let settings: Partial<GameSettings> = {}
    try {
      const sp = url.searchParams.get('settings')
      if (sp) settings = JSON.parse(sp)
    } catch {}

    const room = createRoom(playerId, settings)
    hostSockets.set(room.id, ws)

    ws.send(JSON.stringify({ type: 'room-created', roomId: room.id }))

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'start-game' && room.phase === 'lobby') {
          room.phase = 'starting'
          await portalPublish(`game-${room.id}-questions`, { type: 'starting', countdown: 3 })
          await new Promise(r => setTimeout(r, 3000))
          runQuestion(room).catch(e => console.error(`[Room ${room.id}]`, e))
        }
        if (msg.type === 'kick-player' && msg.playerId) {
          room.players.delete(msg.playerId)
          await portalPublish(`game-${room.id}-leaderboard`, { type: 'leaderboard', players: getLeaderboard(room) })
        }
      } catch {}
    })

    ws.on('close', () => {
      console.log(`[Room ${room.id}] Host disconnected`)
      if (hostSockets.get(room.id) === ws) hostSockets.delete(room.id)
    })
    return
  }

  // ── HOST-RECONNECT — re-attach to an existing room ─────────────────────
  // The host page reopens this connection on mount (e.g. after page refresh).
  // We update the hostSocket reference and send back the current room state.
  if (role === 'host-reconnect') {
    if (!roomId) { ws.close(1008, 'room required'); return }
    const room = rooms.get(roomId)
    if (!room) {
      ws.send(JSON.stringify({ type: 'error', message: 'Room not found or expired' }))
      ws.close()
      return
    }

    // Re-register this as the live host socket
    hostSockets.set(roomId, ws)

    // Send current room state so the host UI can sync
    ws.send(JSON.stringify({
      type: 'room-state',
      phase: room.phase,
      players: getLeaderboard(room),
      questionNumber: room.questionNumber,
      totalQuestions: room.totalQuestions,
    }))

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'start-game' && room.phase === 'lobby') {
          room.phase = 'starting'
          await portalPublish(`game-${room.id}-questions`, { type: 'starting', countdown: 3 })
          await new Promise(r => setTimeout(r, 3000))
          runQuestion(room).catch(e => console.error(`[Room ${room.id}]`, e))
        }
        if (msg.type === 'kick-player' && msg.playerId) {
          room.players.delete(msg.playerId)
          await portalPublish(`game-${room.id}-leaderboard`, { type: 'leaderboard', players: getLeaderboard(room) })
        }
      } catch {}
    })

    ws.on('close', () => {
      console.log(`[Room ${roomId}] Host observer disconnected`)
      if (hostSockets.get(roomId) === ws) hostSockets.delete(roomId)
    })
    return
  }

  // ── PLAYER ────────────────────────────────────────────────────────────────
  if (role === 'player') {
    if (!roomId) { ws.close(1008, 'room required'); return }
    const room = rooms.get(roomId)
    if (!room) { ws.send(JSON.stringify({ type: 'error', message: 'Room not found' })); ws.close(); return }
    // Allow joining during lobby AND starting (3-second countdown) phases
    if (room.phase !== 'lobby' && room.phase !== 'starting') {
      ws.send(JSON.stringify({ type: 'error', message: 'Game already started' }))
      ws.close()
      return
    }

    const player: Player = { id: playerId, name: playerName, score: 0, streak: 0, eliminated: false }
    room.players.set(playerId, player)
    console.log(`[Room ${roomId}] Player joined: ${playerName}`)

    ws.send(JSON.stringify({ type: 'joined', playerId, roomId, players: getLeaderboard(room) }))
    portalPublish(`game-${roomId}-leaderboard`, { type: 'leaderboard', players: getLeaderboard(room) })

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'answer' && room.currentQuestion && room.phase === 'question') {
          const key = `${room.currentQuestion.id}-${playerId}`
          if (room.answers.has(key)) return
          room.answers.set(key, {
            type: 'answer', playerId, playerName,
            questionId: room.currentQuestion.id,
            answerIndex: msg.answerIndex,
            answeredAt: Date.now(),
          })
          ws.send(JSON.stringify({ type: 'answer-received', answerIndex: msg.answerIndex }))
          await portalPublish(`game-${roomId}-questions`, {
            type: 'answer-count',
            count: room.answers.size,
            total: room.players.size,
          })
        }
        if (msg.type === 'reaction') {
          await portalPublish(`game-${roomId}-reactions`, {
            type: 'reaction', playerId, playerName, emoji: msg.emoji,
          })
        }
      } catch {}
    })

    ws.on('close', () => {
      room.players.delete(playerId)
      if (room.phase === 'lobby') {
        portalPublish(`game-${roomId}-leaderboard`, { type: 'leaderboard', players: getLeaderboard(room) })
      }
    })
    return
  }

  ws.close(1008, `Unknown role: ${role}`)
})

httpServer.listen(PORT, () => {
  console.log(`[BrainBattle] Game engine on http://localhost:${PORT}`)
  console.log(`[BrainBattle] Portal: ${PORTAL_SECRET ? 'enabled ✓' : 'DISABLED — set PORTAL_SECRET'}`)
  console.log(`[BrainBattle] OpenRouter: ${OPENROUTER_KEY ? 'enabled ✓' : 'DISABLED — set OPENROUTER_API_KEY'}`)
})
