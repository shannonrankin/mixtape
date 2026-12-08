/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      colors: {
        catalog: {
          50: 'rgb(var(--color-catalog-50) / <alpha-value>)',
          100: 'rgb(var(--color-catalog-100) / <alpha-value>)',
          400: 'rgb(var(--color-catalog-400) / <alpha-value>)',
          500: 'rgb(var(--color-catalog-500) / <alpha-value>)',
          600: 'rgb(var(--color-catalog-600) / <alpha-value>)',
          700: 'rgb(var(--color-catalog-700) / <alpha-value>)',
        },
        mix: {
          50: 'rgb(var(--color-mix-50) / <alpha-value>)',
          100: 'rgb(var(--color-mix-100) / <alpha-value>)',
          400: 'rgb(var(--color-mix-400) / <alpha-value>)',
          500: 'rgb(var(--color-mix-500) / <alpha-value>)',
          600: 'rgb(var(--color-mix-600) / <alpha-value>)',
          700: 'rgb(var(--color-mix-700) / <alpha-value>)',
        },
      },
      boxShadow: {
        studio: '0 4px 24px -4px rgba(15, 23, 42, 0.12), 0 1px 3px 0 rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
