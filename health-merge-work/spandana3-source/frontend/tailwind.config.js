/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#102033',
        health: '#15803d',
        signal: '#2563eb',
        warning: '#f97316'
      }
    }
  },
  plugins: []
};
