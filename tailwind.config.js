/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/index.mobile.html', './src/renderer/src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Theme-driven tokens (flip with [data-theme]). Stored as RGB channels
        // so Tailwind opacity modifiers like bg-surface/50 keep working.
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        paper: 'rgb(var(--c-paper) / <alpha-value>)',
        // Constant dark color for text sitting on the brass accent.
        brasstext: '#0B0E14',
        ledger: {
          green: '#1A7F5A',
          red: '#B8473D',
          brass: '#C9A227',
          slate: 'rgb(var(--c-slate) / <alpha-value>)'
        },
        surface: {
          DEFAULT: 'rgb(var(--c-surface) / <alpha-value>)',
          raised: 'rgb(var(--c-surface-raised) / <alpha-value>)',
          border: 'rgb(var(--c-surface-border) / <alpha-value>)'
        }
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        sans: ['Inter', 'IBM Plex Sans Arabic', 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      letterSpacing: {
        wide2: '0.08em'
      }
    }
  },
  plugins: []
}
