import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: '#0B5D27', 50: '#EAF3EC', 100: '#CFE5D5', 700: '#0B5D27', 800: '#084A1F', 900: '#063817' },
        sprout: { DEFAULT: '#65B307', 50: '#F1F8E6', 100: '#DDEFC2', 600: '#65B307', 700: '#529205' },
        gold: { DEFAULT: '#C9A23F', 50: '#FAF5E8', 100: '#F1E4C0', 600: '#C9A23F', 700: '#A6832C' },
        canvas: '#F8FAF8',
        ink: { DEFAULT: '#1E2923', soft: '#4A5750', mute: '#6B7770' },
        line: '#DCE4DE',
      },
      fontFamily: {
        sans: ['"昭源環方"', '"Chiron GoRound TC"', '"Noto Sans TC"', '"微軟正黑體"', '"Microsoft JhengHei"', 'sans-serif'],
      },
      fontSize: { base: ['17px', '1.7'] },
      borderRadius: { xl2: '1.25rem' },
      boxShadow: { card: '0 1px 2px rgba(11,93,39,.06), 0 4px 16px rgba(11,93,39,.06)' },
    },
  },
  plugins: [],
};
export default config;
