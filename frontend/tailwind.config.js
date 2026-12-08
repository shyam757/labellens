/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#e1eee3',
          100: '#cce2d1',
          200: '#b4d0bd',
          500: '#39765f',
          600: '#285e4a',
          700: '#204e3e',
          800: '#183d30',
          900: '#122f25',
        },
        slate: {
          50: '#eaf3ea',
          100: '#e1ebe2',
          200: '#c2d4c7',
          300: '#708b7b',
          400: '#5e7769',
          500: '#506859',
          600: '#455c50',
          700: '#364e41',
          800: '#2a4035',
          900: '#21372c',
          950: '#162820',
        },
      },
      backgroundColor: {
        // Tint the light card and form surfaces while keeping white text and camera guides.
        white: '#f1f7ef',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
