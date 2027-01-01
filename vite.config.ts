import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dates follow the device's own time zone (she's in the UK), so run tests in
// UK time too — otherwise tests built on UTC dates shift a day west of London.
process.env.TZ = 'Europe/London'

export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
  },
})
