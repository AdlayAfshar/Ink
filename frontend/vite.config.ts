import react from '@vitejs/plugin-react'
// Importing defineConfig from 'vitest/config' (instead of 'vite') adds
// types for the `test` block below. It is still a normal Vite config.
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // jsdom is a fake browser (document, window, localStorage) inside Node,
    // so components can render in tests without opening a real browser.
    environment: 'jsdom',
    // Runs before every test file: adds matchers like toBeInTheDocument().
    setupFiles: ['./src/test/setup.ts'],
  },
})
