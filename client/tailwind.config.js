/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef8fb',
          100: '#d5edf5',
          200: '#afddeb',
          300: '#78c5dc',
          400: '#39a3c5',
          500: '#1d86ab',
          600: '#186c8f',
          700: '#175875',
          800: '#184961',
          900: '#183e52',
          950: '#0f2837',
        },
      },
    },
  },
  plugins: [],
};
