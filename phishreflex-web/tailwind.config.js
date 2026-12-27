/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        rail: { DEFAULT: '#252c36', line: '#414957', icon: '#98a1b1' },
        sun: { DEFAULT: '#ffd73a', deep: '#f2c500' },
        teal: { DEFAULT: '#3b6966', dark: '#2c5350', soft: '#e3efec', text: '#1f5a50' },
        leaf: '#2fbd8d',
        pane: '#f5f4fa',
        wall: '#e9ebf0',
        field: '#eff1f6',
        line: '#e8eaf0',
        ink: '#1d232c',
        slate: '#5c6675',
        reported: '#00704f',
        clicked: '#e96b77',
        coral: { DEFAULT: '#e0606c', soft: '#fdeaec', text: '#a72c3a' },
        amber: { DEFAULT: '#f0a43c', soft: '#fff2dc', text: '#7f4e00' },
        azure: { DEFAULT: '#4a82d8', soft: '#e7effb', text: '#25539b' },
        moss: { DEFAULT: '#7fb069' }
      },
      fontFamily: { sans: ['"Kumbh Sans"', '"Segoe UI"', 'sans-serif'] },
      borderRadius: { frame: '26px' }
    }
  },
  plugins: []
}
