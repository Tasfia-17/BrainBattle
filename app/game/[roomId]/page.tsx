'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useGame } from '@/hooks/use-game'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { cn } from '@/lib/utils'
import type { Player } from '@/types/game'

const OPTION_LABELS = ['A', 'B', 'C', 'D']
const OPTION_COLORS = [
  'border-bb-blue   hover:bg-blue-900/40',
  'border-bb-accent hover:bg-red-900/40',
  'border-bb-green  hover:bg-green-900/40',
  'border-bb-purple hover:bg-purple-900/40',
]
const EMOJIS = ['🔥', '😂', '🤯', '👏', '💀', '🎉']

function getOrCreatePlayerId(): string {
  if (typeof window === 'undefined') return Math.random().toString(36).slice(2)
  let id = sessionStorage.getItem('bb-player-id')
  if (!id) { id = Math.random().toString(36).slice(2); sessionStorage.setItem('bb-player-id', id) }
  return id
}

export default function GameRoomPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const roomId = params.roomId as string
  const playerName = searchParams.get('name') || 'Player'
  const [playerId] = useState(getOrCreatePlayerId)
  const [timeLeft, setTimeLeft] = useState(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const {
    phase, currentQuestion, questionNumber, totalQuestions,
    endsAt, players, correctIndex, myAnswer, answerReceived,
    answerCount, fastestPlayer, commentary, reactions,
    wsStatus, error, me,
    connect, submitAnswer, sendReaction,
  } = useGame({ roomId, playerId, playerName })

  useEffect(() => { connect() }, [connect])

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (!endsAt) return
    timerRef.current = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setTimeLeft(left)
      if (left === 0 && timerRef.current) clearInterval(timerRef.current)
    }, 200)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [endsAt])

  const timerPct = currentQuestion ? (timeLeft / currentQuestion.timeLimit) * 100 : 100

  // ── LOBBY ──────────────────────────────────────────────────────────────────
  if (phase === 'lobby' || phase === 'starting') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-4">
        <GlassSurface className="p-8 w-full max-w-md text-center">
          <h1 className="font-pixel text-bb-gold text-4xl mb-2">ROOM</h1>
          <p className="font-pixel text-bb-accent text-5xl mb-6 tracking-widest">{roomId}</p>
          {phase === 'starting' ? (
            <p className="font-pixel text-bb-green text-2xl animate-pulse">STARTING...</p>
          ) : (
            <>
              <p className="font-pixel text-bb-muted text-sm mb-6">
                {wsStatus === 'connected' ? 'WAITING FOR HOST' : 'CONNECTING...'}
              </p>
              <p className="font-pixel text-bb-blue text-sm mb-3">{players.length} PLAYERS JOINED</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {players.map(p => (
                  <p key={p.id} className={cn('font-pixel text-sm', p.id === playerId ? 'text-bb-gold' : 'text-bb-muted')}>
                    {p.id === playerId ? '> ' : '  '}{p.name}
                  </p>
                ))}
              </div>
            </>
          )}
          {error && <p className="font-pixel text-bb-accent text-xs mt-4">{error}</p>}
        </GlassSurface>
      </main>
    )
  }

  // ── QUESTION ───────────────────────────────────────────────────────────────
  if (phase === 'question' && currentQuestion) {
    return (
      <main className="min-h-screen flex flex-col p-4 max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-3">
          <span className="font-pixel text-bb-muted text-sm">Q {questionNumber}/{totalQuestions}</span>
          <span className="font-pixel text-bb-blue text-sm">{me?.name} — {me?.score ?? 0} PTS</span>
          <span className={cn('font-pixel text-2xl tabular-nums', timeLeft <= 5 ? 'text-bb-accent timer-pulse' : 'text-bb-gold')}>
            {timeLeft}s
          </span>
        </div>

        <div className="pixel-progress mb-5">
          <div className="pixel-progress-fill bg-bb-accent" style={{ width: `${timerPct}%` }} />
        </div>

        <p className="font-pixel text-bb-purple text-xs mb-2 uppercase tracking-widest">
          {currentQuestion.category} — {currentQuestion.difficulty}
        </p>

        <GlassSurface className="p-5 mb-5 question-enter">
          <p className="font-pixel text-bb-text text-lg leading-relaxed">{currentQuestion.text}</p>
        </GlassSurface>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          {currentQuestion.options.map((opt, i) => (
            <button
              key={i}
              onClick={() => submitAnswer(i)}
              disabled={answerReceived}
              className={cn(
                'pixel-btn text-left px-4 py-3 font-pixel text-sm border-2 rounded',
                OPTION_COLORS[i],
                myAnswer === i && 'opacity-100 scale-95 bg-white/10',
                answerReceived && myAnswer !== i && 'opacity-30 cursor-not-allowed',
              )}
            >
              <span className="text-bb-muted mr-2">{OPTION_LABELS[i]}.</span>{opt}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <p className="font-pixel text-bb-muted text-xs">{answerCount}/{players.length} ANSWERED</p>
          <div className="flex gap-2">
            {EMOJIS.map(e => (
              <button key={e} onClick={() => sendReaction(e)} className="text-xl hover:scale-125 transition-transform active:scale-90">{e}</button>
            ))}
          </div>
        </div>

        {/* Floating reactions */}
        <div className="fixed bottom-0 left-0 right-0 pointer-events-none h-32 overflow-hidden">
          {reactions.map(r => (
            <span key={r.id} className="absolute bottom-0 text-3xl reaction-float" style={{ left: `${r.x}%` }}>
              {r.emoji}
            </span>
          ))}
        </div>
      </main>
    )
  }

  // ── REVEAL ─────────────────────────────────────────────────────────────────
  if (phase === 'reveal' && currentQuestion) {
    return (
      <main className="min-h-screen flex flex-col p-4 max-w-2xl mx-auto">
        <GlassSurface className="p-5 mb-4">
          <p className="font-pixel text-bb-muted text-sm mb-3">{currentQuestion.text}</p>
          <div className="grid grid-cols-2 gap-2">
            {currentQuestion.options.map((opt, i) => (
              <div key={i} className={cn(
                'px-3 py-2 font-pixel text-sm border-2 rounded',
                i === correctIndex ? 'border-bb-green bg-green-900/30 text-bb-green'
                  : i === myAnswer ? 'border-bb-accent bg-red-900/30 text-bb-accent'
                  : 'border-bb-border text-bb-muted opacity-40'
              )}>
                {i === correctIndex ? '✓ ' : i === myAnswer && myAnswer !== correctIndex ? '✗ ' : ''}{opt}
              </div>
            ))}
          </div>
        </GlassSurface>
        {commentary && (
          <GlassSurface className="p-4 mb-4" glow="blue">
            <p className="font-pixel text-bb-blue text-sm">🤖 {commentary}</p>
          </GlassSurface>
        )}
        {fastestPlayer && (
          <p className="font-pixel text-bb-gold text-sm text-center mb-4">FASTEST: {fastestPlayer} ⚡</p>
        )}
        <LeaderboardPanel players={players} myId={playerId} />
      </main>
    )
  }

  // ── LEADERBOARD ────────────────────────────────────────────────────────────
  if (phase === 'leaderboard') {
    return (
      <main className="min-h-screen flex flex-col items-center p-4 max-w-lg mx-auto">
        <h2 className="font-pixel text-bb-gold text-3xl mb-6">LEADERBOARD</h2>
        <LeaderboardPanel players={players} myId={playerId} />
        <p className="font-pixel text-bb-muted text-sm mt-6 animate-pulse">NEXT QUESTION COMING...</p>
      </main>
    )
  }

  // ── GAME OVER ──────────────────────────────────────────────────────────────
  if (phase === 'finished') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-4 max-w-lg mx-auto">
        <p className="text-6xl mb-4">🏆</p>
        <h2 className="font-pixel text-bb-gold text-4xl mb-2">GAME OVER</h2>
        {players[0] && <p className="font-pixel text-bb-green text-xl mb-2">WINNER: {players[0].name}</p>}
        {commentary && <p className="font-pixel text-bb-muted text-sm mb-6">{commentary}</p>}
        <LeaderboardPanel players={players} myId={playerId} />
        <a href="/join" className="pixel-btn pixel-btn-accent font-pixel text-lg mt-8 px-8 py-3 inline-block">
          PLAY AGAIN
        </a>
      </main>
    )
  }

  return (
    <main className="min-h-screen flex items-center justify-center">
      <p className="font-pixel text-bb-muted animate-pulse">LOADING...</p>
    </main>
  )
}

function LeaderboardPanel({ players, myId }: { players: Player[]; myId: string }) {
  return (
    <div className="w-full space-y-2">
      {players.slice(0, 10).map((p, i) => (
        <div key={p.id} className={cn(
          'flex items-center justify-between px-4 py-2 pixel-card rounded',
          p.id === myId && 'border-bb-gold',
          p.eliminated && 'opacity-40',
        )}>
          <div className="flex items-center gap-3">
            <span className={cn('font-pixel text-xl w-8', i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : 'text-bb-muted')}>
              {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
            </span>
            <span className={cn('font-pixel text-sm', p.id === myId ? 'text-bb-gold' : 'text-bb-text')}>
              {p.name}
              {p.streak > 1 && <span className="text-bb-accent ml-2">🔥{p.streak}</span>}
              {p.eliminated && <span className="text-bb-muted ml-2">[OUT]</span>}
            </span>
          </div>
          <span className={cn('font-pixel text-lg tabular-nums', p.lastCorrect ? 'text-bb-green' : 'text-bb-muted')}>
            {p.score}
          </span>
        </div>
      ))}
    </div>
  )
}
