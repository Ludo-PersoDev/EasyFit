/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Outfit Variable"', 'Outfit', 'system-ui', 'sans-serif'],
      },
      // Palette « Élan », tirée du logo
      colors: {
        brand: {
          soft: '#eceafd',
          muted: '#dcd9ff',
          light: '#6d64e0',
          DEFAULT: '#4338ca',
          dark: '#362ca8',
        },
        ink: {
          DEFAULT: '#1e1b4b',
          soft: '#5b5880',
        },
        mint: {
          DEFAULT: '#34d399',
          dark: '#22c087',
        },
      },
    },
  },
  plugins: [],
}
