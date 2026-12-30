/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        raised: token('raised'),
        ink: token('ink'),
        muted: token('muted'),
        line: token('line'),
        gold: token('gold'),
        goldfill: token('gold-fill'),
        ongold: token('on-gold'),
        kumkum: token('red'),
        kumkumfill: token('red-fill'),
        tulasi: token('green'),
        tulasifill: token('green-fill'),
        peacock: token('teal'),
      },
      fontFamily: {
        ui: ['"Anek Latin"', '"Anek Telugu"', '"Anek Devanagari"', 'system-ui', 'sans-serif'],
        display: ['"Rozha One"', '"Anek Telugu"', '"Anek Devanagari"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
