'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { GlassSurface } from '@/components/ui/GlassSurface'

export default function HostNewPage() {
  const router = useRouter()
  const [questions, setQuestions] = useState(10)
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed')
  const [eliminate, setEliminate] = useState(false)
  const [status, setStatus] = useState<'idle' | 'connecting'>('idle')

  // Stable host ID for this browser session — used for reconnect
  const hostId = useRef(
    typeof window !== 'undefined'
      ? (sessionStorage.getItem('bb-host-id') || Math.random().toString(36).slice(2))
      : Math.random().toString(36).slice(2)
  )

  const handleCreate = () => {
    setStatus('connecting')

    const wsBase = process.env.NEXT_PUBLIC_WS_URL
      || `ws://${window.location.hostname}:8080`

    const settings = JSON.stringify({
      totalQuestions: questions,
      difficulty,
      eliminateAfterWrong: eliminate,
    })

    const ws = new WebSocket(
      `${wsBase}?role=host&player=${encodeURIComponent(hostId.current)}&settings=${encodeURIComponent(settings)}`
    )

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data)
        if (msg.type === 'room-created') {
          // Persist hostId so /host/[roomId] can reconnect to the same room
          sessionStorage.setItem('bb-host-id', hostId.current)
          ws.close()
          router.push(`/host/${msg.roomId}`)
        }
      } catch {}
    }

    ws.onerror = () => {
      setStatus('idle')
      alert('Could not connect to game server. Is it running?\n\nLocal: npm run server\nProduction: set NEXT_PUBLIC_WS_URL')
    }

    ws.onclose = () => {
      if (status === 'connecting') setStatus('idle')
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <h1 className="font-pixel text-bb-gold text-4xl mb-8">HOST A GAME</h1>

      <GlassSurface className="p-8 w-full max-w-md">
        <div className="space-y-6">
          <div>
            <label className="font-pixel text-bb-blue text-sm block mb-2">QUESTIONS: {questions}</label>
            <input
              type="range" min={5} max={20} value={questions}
              onChange={e => setQuestions(Number(e.target.value))}
              className="w-full accent-bb-accent"
            />
            <div className="flex justify-between font-pixel text-bb-muted text-xs mt-1">
              <span>5</span><span>20</span>
            </div>
          </div>

          <div>
            <label className="font-pixel text-bb-blue text-sm block mb-2">DIFFICULTY</label>
            <div className="flex gap-2 flex-wrap">
              {(['easy', 'medium', 'hard', 'mixed'] as const).map(d => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`pixel-btn font-pixel text-sm px-3 py-1 ${difficulty === d ? 'pixel-btn-accent' : 'pixel-btn-outline'}`}
                >
                  {d.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox" id="eliminate" checked={eliminate}
              onChange={e => setEliminate(e.target.checked)}
              className="w-4 h-4 accent-bb-accent"
            />
            <label htmlFor="eliminate" className="font-pixel text-bb-muted text-sm cursor-pointer">
              ELIMINATE ON WRONG ANSWER
            </label>
          </div>

          <button
            onClick={handleCreate}
            disabled={status === 'connecting'}
            className={`pixel-btn pixel-btn-gold w-full font-pixel text-xl py-3 ${status === 'connecting' ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {status === 'connecting' ? 'CREATING...' : 'CREATE ROOM'}
          </button>
        </div>
      </GlassSurface>

      <a href="/" className="font-pixel text-bb-muted text-sm mt-6 hover:text-bb-blue transition-colors">
        BACK TO HOME
      </a>
    </main>
  )
}
