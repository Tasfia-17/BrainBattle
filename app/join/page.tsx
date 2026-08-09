'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Suspense } from 'react'

function JoinForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [roomId, setRoomId] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Pre-fill room code if coming from a host share link: /join?room=ABC123
  useEffect(() => {
    const r = searchParams.get('room')
    if (r) setRoomId(r.toUpperCase())
  }, [searchParams])

  const handleJoin = () => {
    const r = roomId.trim().toUpperCase()
    const n = name.trim()
    if (!r) { setError('Enter a room code'); return }
    if (!n) { setError('Enter your name'); return }
    if (r.length < 4) { setError('Room code must be at least 4 characters'); return }
    setError(null)
    router.push(`/game/${r}?name=${encodeURIComponent(n)}`)
  }

  return (
    <div className="pixel-card rounded-lg p-8 w-full max-w-sm">
      <h1 className="font-pixel text-bb-gold text-3xl mb-6 text-center">JOIN GAME</h1>

      <div className="space-y-4">
        <div>
          <label className="font-pixel text-bb-blue text-sm block mb-2">YOUR NAME</label>
          <input
            className="pixel-input w-full text-lg font-pixel"
            placeholder="PLAYER_ONE"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleJoin()}
            maxLength={20}
            autoFocus
          />
        </div>

        <div>
          <label className="font-pixel text-bb-blue text-sm block mb-2">ROOM CODE</label>
          <input
            className="pixel-input w-full text-2xl font-pixel tracking-widest uppercase"
            placeholder="ABC123"
            value={roomId}
            onChange={e => setRoomId(e.target.value.toUpperCase())}
            onKeyDown={e => e.key === 'Enter' && handleJoin()}
            maxLength={8}
          />
        </div>

        {error && (
          <p className="font-pixel text-bb-accent text-sm">{error}</p>
        )}

        <button
          onClick={handleJoin}
          className="pixel-btn pixel-btn-accent w-full font-pixel text-xl py-3 mt-2"
        >
          JOIN BATTLE
        </button>
      </div>
    </div>
  )
}

export default function JoinPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <Link href="/" className="font-pixel text-bb-accent text-3xl mb-10 hover:text-bb-gold transition-colors">
        BRAINBATTLE
      </Link>

      {/* Suspense required for useSearchParams in Next.js App Router */}
      <Suspense fallback={
        <div className="pixel-card rounded-lg p-8 w-full max-w-sm">
          <p className="font-pixel text-bb-muted text-center">LOADING...</p>
        </div>
      }>
        <JoinForm />
      </Suspense>

      <Link href="/host/new" className="mt-6 font-pixel text-bb-muted text-sm hover:text-bb-blue transition-colors">
        Want to host? Create a room
      </Link>
    </main>
  )
}
