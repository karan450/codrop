/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Outfit"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#050506',
          900: '#0A0A0C',
          850: '#101014',
          800: '#16161B',
          700: '#22222A',
        },
        saffron: {
          400: '#FFB366',
          500: '#FF9933',
          600: '#FF7700',
          700: '#CC5500',
        },
      },
      boxShadow: {
        saffron: '0 0 32px -6px rgba(255, 153, 51, 0.35)',
        'saffron-sm': '0 0 16px -4px rgba(255, 153, 51, 0.3)',
      },
    },
  },
  plugins: [],
};
