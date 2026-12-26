import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { cpSync, readFileSync, readdirSync } from 'node:fs'

/** The game's build number: how many commits the project has (so it goes up with every commit). */
function buildNumber() {
  try {
    return execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return '?'
  }
}

/**
 * Publishes the preview pages with the game, as they are (they're plain HTML and JavaScript), at previews/.
 * Each must ask search engines to stay away: the build stops if one doesn't.
 */
function previewPages(): Plugin {
  return {
    name: 'preview-pages',
    apply: 'build',
    writeBundle({ dir }) {
      for (const page of readdirSync('previews', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html')))
        if (!/<meta name="robots" content="noindex/.test(readFileSync(`previews/${page}`, 'utf8'))) this.error(`previews/${page} has no robots "noindex" tag (copy it from previews/index.html).`)
      cpSync('previews', `${dir}/previews`, { recursive: true })
    },
  }
}

export default defineConfig({
  plugins: [react(), previewPages()],
  // The game, and the tuning page.
  build: { rollupOptions: { input: ['index.html', 'tuning.html'] } },
  // Relative paths, so the built game works at any web address.
  base: './',
  // Read in the game as __BUILD__ (worked out when the dev server starts or the game is built).
  define: { __BUILD__: JSON.stringify(buildNumber()) },
  server: {
    // The folder is shared from Windows into Docker, where file-change alerts
    // don't always arrive. Check for changes on a timer instead.
    watch: { usePolling: true, interval: 1000, binaryInterval: 1000, ignored: ['**/pixel-game-starter/**', '**/dist/**', '**/screenshots/**'] },
  },
  // (Only this game's pages: not the starter template's, in its own folder in here.)
  optimizeDeps: { entries: ['index.html', 'tuning.html'] },
})
