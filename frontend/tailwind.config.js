/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        temple: {
          saffron: '#d95a00',      // Deep temple orange
          gold: '#b8860b',         // Dark goldenrod accent
          goldLight: '#ffd700',    // Bright gold highlights
          blue: '#111e38',         // Deep devotional background blue
          blueLight: '#1d2f54',    // Lighter shade of navy
          cream: '#faf6e8',        // Warm sacred background cream
          creamLight: '#fdfbf7',   // Ultra-light serene cream
        }
      }
    },
  },
  plugins: [],
}
