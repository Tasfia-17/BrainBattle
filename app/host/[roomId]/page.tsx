'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useChannel } from '@portalsdk/react'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { cn } from '@/lib/utils'
import type { Player, LeaderboardMessage, QuestionMessage } from '@/types/game'

export default function HostRoomPage() {
  const params = useParams()
  const roomId = params.roomId as string

  const [players, setPlayers] = useState<Player[]>([])
  const [phase, setPhase] = useState<string>('lobby')
  const [questionNumber, setQuestionNumber] = useState(0)
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [commentary, setCommentary] = useState<string | undefined>()
  const [started, setStarted] = useState(false)
  const [answerCount, setAnswerCount] = useState(0)
  const [copied, setCopied] = useState(false)
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'error'>('connecting')

  // The host WebSocket — opened once and kept alive for the session.
  // The host was created from /host/new which stored the hostId in sessionStorage.
  const wsRef = useRef<WebSocket | null>(null)

  const joinUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/join?room=${roomId}`
    : `/join?room=${roomId}`

  // ── Reconnect host WS to the EXISTING room ──────────────────────────────
  // The server accepts role=host-reconnect to re-attach to an existing room
  // without creating a new one. We use the hostId stored by /host/new.
  useEffect(() => {
    const wsBase = process.env.NEXT_PUBLIC_WS_URL
      || (typeof window !== 'undefined' ? `ws://${window.location.hostname}:8080` : 'ws://localhost:8080')

    const hostId = sessionStorage.getItem('bb-host-id') || 'host'

    const connect = () => {
      const ws = new WebSocket(
        `${wsBase}?role=host-reconnect&room=${encodeURIComponent(roomId)}&player=${encodeURIComponent(hostId)}`
      )
      wsRef.current = ws

      ws.onopen = () => setWsStatus('connected')
      ws.onclose = () => {
        setWsStatus('connecting')
        wsRef.current = null
        // Reconnect after 2 s if the page is still mounted
        setTimeout(connect, 2000)
      }
      ws.onerror = () => {
        setWsStatus('error')
        ws.close()
      }
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          // Server sends current room state on reconnect
          if (msg.type === 'room-state') {
            setPhase(msg.phase || 'lobby')
            setPlayers(msg.players || [])
            if (msg.totalQuestions) setTotalQuestions(msg.totalQuestions)
            if (msg.questionNumber) setQuestionNumber(msg.questionNumber)
          }
        } catch {}
      }
    }

    connect()
    return () => {
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [roomId])

  // ── Portal: leaderboard channel ─────────────────────────────────────────
  useChannel<LeaderboardMessage>({
    channelId: `game-${roomId}-leaderboard`,
    history: 1,
    onMessage: (msg) => {
      const c = msg.content
      if (c.players) setPlayers(c.players)
      if (c.type === 'leaderboard') {
        setPhase(prev =>
          prev === 'lobby' || prev === 'starting' || prev === 'question' ? prev : 'leaderboard'
        )
      }
      if (c.type === 'reveal') {
        setPhase(prev => prev === 'question' ? 'reveal' : prev)
        setCommentary(c.commentary)
      }
      if (c.type === 'game-over') { setPhase('finished'); setCommentary(c.commentary) }
    },
  })

  // ── Portal: questions channel ────────────────────────────────────────────
  useChannel<QuestionMessage>({
    channelId: `game-${roomId}-questions`,
    history: 'none',
    onMessage: (msg) => {
      const c = msg.content
      if (c.type === 'starting') setPhase('starting')
      if (c.type === 'question') {
        setPhase('question')
        setQuestionNumber(c.questionNumber)
        setTotalQuestions(c.totalQuestions)
        setAnswerCount(0)
      }
      if (c.type === 'answer-count') {
        setAnswerCount(c.count)
      }
    },
  })

  // ── Start game — send over the live host WS ─────────────────────────────
  const startGame = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      alert('Not connected to game server. Wait a moment and try again.')
      return
    }
    wsRef.current.send(JSON.stringify({ type: 'start-game' }))
    setStarted(true)
    setPhase('starting')
  }

  const copyLink = () => {
    navigator.clipboard.writeText(joinUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const phaseLabel: Record<string, string> = {
    lobby: 'WAITING FOR PLAYERS',
    starting: 'STARTING...',
    question: `QUESTION ${questionNumber}/${totalQuestions}`,
    reveal: 'REVEALING ANSWER',
    leaderboard: 'LEADERBOARD',
    finished: 'GAME OVER',
  }

  return (
    <main className="min-h-screen p-4 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-pixel text-bb-gold text-3xl">HOST CONTROL</h1>
          <p className="font-pixel text-bb-accent text-xl tracking-widest">ROOM: {roomId}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className={cn(
            'font-pixel text-sm px-3 py-1 border-2 rounded',
            phase === 'question' ? 'border-bb-green text-bb-green' :
            phase === 'finished' ? 'border-bb-muted text-bb-muted' :
            'border-bb-blue text-bb-blue'
          )}>
            {phaseLabel[phase] || phase.toUpperCase()}
          </div>
          <div className={cn(
            'font-pixel text-xs px-2 py-0.5 rounded',
            wsStatus === 'connected' ? 'text-bb-green' :
            wsStatus === 'error' ? 'text-bb-accent' :
            'text-bb-muted animate-pulse'
          )}>
            WS: {wsStatus}
          </div>
        </div>
      </div>

      {/* Share link */}
      <GlassSurface className="p-4 mb-6">
        <p className="font-pixel text-bb-muted text-xs mb-2">SHARE THIS LINK WITH PLAYERS</p>
        <div className="flex gap-2">
          <code className="font-pixel text-bb-blue text-xs flex-1 bg-bb-panel px-3 py-2 rounded truncate">
            {joinUrl}
          </code>
          <button onClick={copyLink} className="pixel-btn pixel-btn-outline font-pixel text-xs px-3 py-1">
            {copied ? 'COPIED!' : 'COPY'}
          </button>
        </div>
      </GlassSurface>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Players list */}
        <GlassSurface className="p-5">
          <p className="font-pixel text-bb-blue text-sm mb-4">{players.length} PLAYERS</p>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {players.length === 0 && (
              <p className="font-pixel text-bb-muted text-xs">Waiting for players to join...</p>
            )}
            {players.map((p, i) => (
              <div key={p.id} className={cn(
                'flex justify-between items-center px-3 py-1 rounded',
                p.eliminated ? 'opacity-30' : ''
              )}>
                <span className={cn('font-pixel text-sm', i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : 'text-bb-text')}>
                  #{i + 1} {p.name}
                  {p.streak > 1 && <span className="text-bb-accent ml-1">🔥{p.streak}</span>}
                </span>
                <span className="font-pixel text-bb-muted text-sm tabular-nums">{p.score}</span>
              </div>
            ))}
          </div>
        </GlassSurface>

        {/* Controls */}
        <div className="space-y-4">
          {phase === 'lobby' && (
            <GlassSurface className="p-5" glow="green">
              <p className="font-pixel text-bb-muted text-xs mb-4">
                {players.length} player{players.length !== 1 ? 's' : ''} ready
              </p>
              <button
                onClick={startGame}
                disabled={started || players.length === 0 || wsStatus !== 'connected'}
                className={cn(
                  'pixel-btn pixel-btn-green w-full font-pixel text-xl py-3',
                  (started || players.length === 0 || wsStatus !== 'connected') && 'opacity-50 cursor-not-allowed'
                )}
              >
                {started ? 'STARTING...' : wsStatus !== 'connected' ? 'CONNECTING...' : 'START GAME'}
              </button>
              {players.length === 0 && (
                <p className="font-pixel text-bb-muted text-xs text-center mt-2">
                  Need at least 1 player
                </p>
              )}
            </GlassSurface>
          )}

          {phase === 'question' && (
            <GlassSurface className="p-5" glow="accent">
              <p className="font-pixel text-bb-green text-sm text-center">QUESTION IN PROGRESS</p>
              <p className="font-pixel text-bb-muted text-xs text-center mt-2">
                {answerCount}/{players.length} answered
              </p>
              <div className="pixel-progress mt-3">
                <div
                  className="pixel-progress-fill bg-bb-green"
                  style={{ width: players.length > 0 ? `${(answerCount / players.length) * 100}%` : '0%' }}
                />
              </div>
            </GlassSurface>
          )}

          {commentary && (
            <GlassSurface className="p-4" glow="blue">
              <p className="font-pixel text-bb-blue text-xs">🤖 {commentary}</p>
            </GlassSurface>
          )}

          {phase === 'finished' && (
            <GlassSurface className="p-5 text-center">
              <p className="text-4xl mb-3">🏆</p>
              <p className="font-pixel text-bb-gold text-xl mb-2">GAME OVER</p>
              {players[0] && (
                <p className="font-pixel text-bb-green text-sm">WINNER: {players[0].name}</p>
              )}
              <a href="/host/new" className="pixel-btn pixel-btn-accent font-pixel text-sm mt-4 inline-block px-6 py-2">
                NEW GAME
              </a>
            </GlassSurface>
          )}
        </div>
      </div>
    </main>
  )
}
