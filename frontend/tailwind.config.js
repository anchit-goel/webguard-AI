/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        ink: '#000000',
        paper: '#FFFFFF',
        brand: { DEFAULT: '#7C3AED', deep: '#4C1D95', soft: '#DDD6FE', wash: '#EDE9FE' },
        zap: '#FACC15',
        sev: {
          critical: '#EF4444',
          high: '#F97316',
          medium: '#FACC15',
          low: '#34D399',
          info: '#93C5FD',
        },
        // Semantic surface tokens switch with the theme through CSS variables.
        surface: 'var(--c-surface)',
        canvas: 'var(--c-canvas)',
        fg: 'var(--c-fg)',
        line: 'var(--c-line)',
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Archivo Black"', 'system-ui', 'sans-serif'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderWidth: { 3: '3px' },
      borderRadius: { brut: '4px' },
      boxShadow: {
        brut: '6px 6px 0 var(--c-line)',
        'brut-sm': '3px 3px 0 var(--c-line)',
        'brut-lg': '10px 10px 0 var(--c-line)',
        'brut-hover': '9px 9px 0 var(--c-line)',
        none: 'none',
      },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        pop: { from: { transform: 'scale(.92)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } },
        slide: { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        shimmer: { '0%': { backgroundPosition: '200% 0' }, '100%': { backgroundPosition: '-200% 0' } },
        blink: { '50%': { opacity: '.25' } },
      },
      animation: {
        marquee: 'marquee 28s linear infinite',
        pop: 'pop .18s ease-out',
        slide: 'slide .22s ease-out',
        shimmer: 'shimmer 1.6s linear infinite',
        blink: 'blink 1.1s steps(2) infinite',
      },
    },
  },
  plugins: [],
}
