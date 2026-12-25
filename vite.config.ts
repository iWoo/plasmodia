import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'

/** The game's build number: how many commits the project has (so it goes up with every commit). */
function buildNumber() {
  try {
    return execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return '?'
  }
}

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the built game works at any web address.
  base: './',
  // Read in the game as __BUILD__ (worked out when the dev server starts or the game is built).
  define: { __BUILD__: JSON.stringify(buildNumber()) },
  server: {
    // The folder is shared from Windows into Docker, where file-change alerts
    // don't always arrive. Check for changes on a timer instead.
    watch: { usePolling: true, interval: 300, ignored: ['**/pixel-game-starter/**'] },
  },
  // (Only this game's pages: not the starter template's, in its own folder in here.)
  optimizeDeps: { entries: ['index.html', 'tuning.html', 'sounds.html'] },
})
