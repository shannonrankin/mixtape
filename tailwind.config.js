/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      spacing: {
        88: '22rem'
      },
      colors: {
        canvas: 'rgb(var(--mt-bg-canvas-rgb) / <alpha-value>)',
        surface: 'rgb(var(--mt-bg-surface-rgb) / <alpha-value>)',
        subtle: 'rgb(var(--mt-bg-subtle-rgb) / <alpha-value>)',
        ink: 'rgb(var(--mt-text-ink-rgb) / <alpha-value>)',
        muted: 'rgb(var(--mt-text-muted-rgb) / <alpha-value>)',
        primary: 'rgb(var(--mt-accent-primary-rgb) / <alpha-value>)',
        secondary: 'rgb(var(--mt-accent-secondary-rgb) / <alpha-value>)',
        tertiary: 'rgb(var(--mt-accent-tertiary-rgb) / <alpha-value>)',
        bordercol: 'rgb(var(--mt-border-color-rgb) / <alpha-value>)'
      },
      boxShadow: {
        studio: '0 10px 30px -10px rgba(15, 23, 42, 0.08), 0 2px 6px -1px rgba(15, 23, 42, 0.04)',
        elevated: '0 20px 45px -12px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.06)'
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        calm: 'cubic-bezier(0.22, 1, 0.36, 1)'
      }
    }
  },
  plugins: []
};
