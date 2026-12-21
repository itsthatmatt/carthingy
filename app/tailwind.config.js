/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: { bg: '#121218', ink: '#f2efe6', dim: '#8b8b9a', orange: '#ff6a1f', teal: '#35c2b0', line: '#2c2c38' },
      fontFamily: { pixel: ['"Pixelify Sans"', 'monospace'], num: ['VT323', 'monospace'], vt: ['VT323', 'monospace'] },
      opacity: { 45: '.45' },
    },
  },
  plugins: [],
}
