import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the built game works at any web address.
  base: './',
  server: {
    // The folder is shared from Windows into Docker, where file-change alerts
    // don't always arrive. Check for changes on a timer instead.
    watch: { usePolling: true, interval: 300 },
  },
})
