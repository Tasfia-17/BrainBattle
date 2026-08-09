/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['VT323', 'monospace'],
        mono: ['Courier New', 'monospace'],
      },
      colors: {
        // BrainBattle pixel palette
        bb: {
          bg:      '#0d0d1a',
          surface: '#1a1a2e',
          panel:   '#16213e',
          border:  '#0f3460',
          accent:  '#e94560',
          gold:    '#ffd700',
          silver:  '#c0c0c0',
          bronze:  '#cd7f32',
          green:   '#00ff88',
          blue:    '#4fc3f7',
          purple:  '#ce93d8',
          yellow:  '#fff176',
          text:    '#e0e0ff',
          muted:   '#6b6b9a',
        },
      },
      boxShadow: {
        pixel:    '4px 4px 0px 0px rgba(0,0,0,1)',
        'pixel-sm': '2px 2px 0px 0px rgba(0,0,0,1)',
        'pixel-accent': '4px 4px 0px 0px #e94560',
        'pixel-gold':   '4px 4px 0px 0px #b8960c',
        glow:     '0 0 20px rgba(233,69,96,0.5)',
        'glow-green': '0 0 20px rgba(0,255,136,0.4)',
        'glow-blue':  '0 0 20px rgba(79,195,247,0.4)',
      },
      animation: {
        'pulse-fast': 'pulse 0.8s cubic-bezier(0.4,0,0.6,1) infinite',
        'bounce-sm':  'bounce 1s infinite',
        'spin-slow':  'spin 3s linear infinite',
        'fade-in':    'fadeIn 0.3s ease-in-out',
        'slide-up':   'slideUp 0.3s ease-out',
        'countdown':  'countdown 1s linear forwards',
        'shake':      'shake 0.4s ease-in-out',
        'score-pop':  'scorePop 0.5s cubic-bezier(0.36,0.07,0.19,0.97)',
      },
      keyframes: {
        fadeIn:   { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp:  { '0%': { transform: 'translateY(20px)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
        shake:    { '0%,100%': { transform: 'translateX(0)' }, '20%,60%': { transform: 'translateX(-6px)' }, '40%,80%': { transform: 'translateX(6px)' } },
        scorePop: { '0%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.4)' }, '100%': { transform: 'scale(1)' } },
      },
    },
  },
  plugins: [],
}
