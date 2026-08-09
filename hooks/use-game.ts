'use client'

/**
 * useGame — Portal subscriptions + WebSocket for BrainBattle
 *
 * Portal channels:
 *   game-{id}-questions    questions + answer counts  (history: 1 for late-joiner recovery)
 *   game-{id}-leaderboard  reveal, scores, game-over  (history: 10)
 *   game-{id}-reactions    emoji reactions             (history: none)
 *
 * WebSocket (game engine):
 *   - joining as a player (lobby phase)
 *   - submitting answers
 *   - sending reactions
 *
 * Late-joiner recovery:
 *   history: 1 on questions channel means a player joining mid-question gets
 *   the current question replayed from Portal's message store on connect.
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import { useChannel } from '@portalsdk/react'
import type {
  GamePhase, Player, Question,
  QuestionMessage, LeaderboardMessage, ReactionMessage,
} from '@/types/game'

interface FloatingReaction {
  id: string
  emoji: string
  x: number
}

interface UseGameOptions {
  roomId: string
  playerId: string
  playerName: string
  wsUrl?: string
}

export function useGame({ roomId, playerId, playerName, wsUrl }: UseGameOptions) {
  const [phase, setPhase] = useState<GamePhase>('lobby')
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null)
  const [questionNumber, setQuestionNumber] = useState(0)
  const [totalQuestions, setTotalQuestions] = useState(10)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [correctIndex, setCorrectIndex] = useState<number | null>(null)
  const [myAnswer, setMyAnswer] = useState<number | null>(null)
  const [answerReceived, setAnswerReceived] = useState(false)
  const [answerCount, setAnswerCount] = useState(0)
  const [fastestPlayer, setFastestPlayer] = useState<string | undefined>()
  const [commentary, setCommentary] = useState<string | undefined>()
  const [reactions, setReactions] = useState<FloatingReaction[]>([])
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected')
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)

  // ── Portal: questions channel ─────────────────────────────────────────────
  // history: 1 — late joiners get the current question replayed on connect
  useChannel<QuestionMessage>({
    channelId: `game-${roomId}-questions`,
    history: 1,
    onMessage: (msg) => {
      const c = msg.content
      if (c.type === 'starting') {
        setPhase('starting')
        setCorrectIndex(null)
        setMyAnswer(null)
        setAnswerReceived(false)
        setAnswerCount(0)
      } else if (c.type === 'question') {
        setPhase('question')
        setCurrentQuestion(c.question)
        setQuestionNumber(c.questionNumber)
        setTotalQuestions(c.totalQuestions)
        // endsAt is absolute epoch ms — works correctly for late joiners
        setEndsAt(c.endsAt)
        setCorrectIndex(null)
        setMyAnswer(null)
        setAnswerReceived(false)
        setAnswerCount(0)
      } else if (c.type === 'answer-count') {
        setAnswerCount(c.count)
      }
    },
  })

  // ── Portal: leaderboard channel ───────────────────────────────────────────
  // history: 1 — just enough to catch the latest leaderboard/reveal on reconnect.
  // We guard phase transitions so a replayed reveal from a previous round cannot
  // overwrite the question phase the player is currently in.
  useChannel<LeaderboardMessage>({
    channelId: `game-${roomId}-leaderboard`,
    history: 1,
    onMessage: (msg) => {
      const c = msg.content
      if (c.type === 'leaderboard') {
        setPlayers(c.players)
        // Only move to leaderboard phase if we are past lobby/starting —
        // prevents a replayed leaderboard message from stomping on question phase
        setPhase(prev =>
          prev === 'lobby' || prev === 'starting' || prev === 'question' ? prev : 'leaderboard'
        )
      } else if (c.type === 'reveal') {
        setPlayers(c.players)
        setCorrectIndex(c.correctIndex ?? null)
        setFastestPlayer(c.fastestPlayer)
        setCommentary(c.commentary)
        // Only move to reveal if we were actually in question phase —
        // prevents stale reveal from history overriding an active question
        setPhase(prev => prev === 'question' ? 'reveal' : prev)
      } else if (c.type === 'game-over') {
        setPlayers(c.players)
        setCommentary(c.commentary)
        setPhase('finished')
      }
    },
  })

  // ── Portal: reactions channel ─────────────────────────────────────────────
  useChannel<ReactionMessage>({
    channelId: `game-${roomId}-reactions`,
    history: 'none',
    onMessage: (msg) => {
      const reaction: FloatingReaction = {
        id: msg.id,
        emoji: msg.content.emoji,
        x: Math.random() * 80 + 10,
      }
      setReactions(prev => [...prev.slice(-9), reaction])
      setTimeout(() => {
        setReactions(prev => prev.filter(r => r.id !== reaction.id))
      }, 1600)
    },
  })

  // ── WebSocket to game engine ──────────────────────────────────────────────
  const connect = useCallback(() => {
    const base = wsUrl
      || process.env.NEXT_PUBLIC_WS_URL
      || (typeof window !== 'undefined' ? `ws://${window.location.hostname}:8080` : 'ws://localhost:8080')

    const url = `${base}?role=player&room=${encodeURIComponent(roomId)}&player=${encodeURIComponent(playerId)}&name=${encodeURIComponent(playerName)}`
    const ws = new WebSocket(url)
    wsRef.current = ws
    setWsStatus('connecting')

    ws.onopen = () => setWsStatus('connected')
    ws.onclose = () => { setWsStatus('disconnected'); wsRef.current = null }
    ws.onerror = () => setError('Connection to game server failed')

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data)
        if (msg.type === 'joined') {
          setPlayers(msg.players || [])
          setPhase('lobby')
        } else if (msg.type === 'answer-received') {
          setMyAnswer(msg.answerIndex)
          setAnswerReceived(true)
        } else if (msg.type === 'error') {
          setError(msg.message)
        }
      } catch {}
    }
  }, [roomId, playerId, playerName, wsUrl])

  const submitAnswer = useCallback((answerIndex: number) => {
    if (wsRef.current?.readyState === WebSocket.OPEN && !answerReceived) {
      wsRef.current.send(JSON.stringify({ type: 'answer', answerIndex }))
    }
  }, [answerReceived])

  const sendReaction = useCallback((emoji: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reaction', emoji }))
    }
  }, [])

  const disconnect = useCallback(() => {
    wsRef.current?.close()
    wsRef.current = null
  }, [])

  useEffect(() => () => { wsRef.current?.close() }, [])

  const me = players.find(p => p.id === playerId)

  return {
    phase,
    currentQuestion,
    questionNumber,
    totalQuestions,
    endsAt,
    players,
    correctIndex,
    myAnswer,
    answerReceived,
    answerCount,
    fastestPlayer,
    commentary,
    reactions,
    wsStatus,
    error,
    me,
    connect,
    disconnect,
    submitAnswer,
    sendReaction,
  }
}
