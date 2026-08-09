import Link from 'next/link'

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-16">
      {/* Logo */}
      <div className="text-center mb-12">
        <div className="inline-block mb-4">
          <span className="font-pixel text-7xl sm:text-9xl text-bb-accent" style={{ textShadow: '4px 4px 0 #7a0010, 0 0 40px rgba(233,69,96,0.5)' }}>
            BRAIN
          </span>
          <br />
          <span className="font-pixel text-7xl sm:text-9xl text-bb-gold" style={{ textShadow: '4px 4px 0 #7a5a00, 0 0 40px rgba(255,215,0,0.4)' }}>
            BATTLE
          </span>
        </div>
        <p className="text-bb-muted text-sm tracking-widest uppercase font-pixel text-xl">
          AI Realtime Game Show
        </p>
      </div>

      {/* CTA buttons */}
      <div className="flex flex-col sm:flex-row gap-4 mb-16">
        <Link href="/join">
          <button className="pixel-btn pixel-btn-accent text-xl px-8 py-3 font-pixel">
            PLAY NOW
          </button>
        </Link>
        <Link href="/host/new">
          <button className="pixel-btn pixel-btn-outline text-xl px-8 py-3 font-pixel">
            HOST GAME
          </button>
        </Link>
      </div>

      {/* Feature cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl w-full">
        {[
          {
            icon: '🤖',
            title: 'AI Questions',
            desc: 'GPT-4o generates fresh questions every round. No repeated trivia.',
          },
          {
            icon: '⚡',
            title: 'Portal Realtime',
            desc: 'Every question, score, and reaction delivered instantly via Portal channels.',
          },
          {
            icon: '🏆',
            title: 'Live Leaderboard',
            desc: 'See who answers fastest. Speed bonuses. Emoji reactions. Pure chaos.',
          },
        ].map((f) => (
          <div key={f.title} className="pixel-card p-5 rounded-lg">
            <div className="text-3xl mb-3">{f.icon}</div>
            <h3 className="font-pixel text-bb-blue text-xl mb-2">{f.title}</h3>
            <p className="text-bb-muted text-sm leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </div>

      {/* Portal badge */}
      <p className="mt-12 font-pixel text-bb-muted text-sm">
        POWERED BY{' '}
        <span className="text-bb-blue">PORTAL</span>
        {' '}+{' '}
        <span className="text-bb-green">OPENROUTER</span>
      </p>
    </main>
  )
}
