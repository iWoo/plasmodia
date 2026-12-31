import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** The game's build number: how many commits the project has (so it goes up with every commit). */
function buildNumber() {
  try {
    return execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return '?'
  }
}

/** The end of the line at the top of every preview page (Lab / Page · Build 384): the page only holds a mark where it goes. */
const withBuild = (html: string) => html.replace('<!--build-->', () => ` · Build ${buildNumber()}`)

/** ...while developing. (labPages does it for the published ones.) */
function pageBuild(): Plugin {
  return { name: 'page-build', apply: 'serve', transformIndexHtml: withBuild }
}

/**
 * Publishes the Research Lab and the preview pages with the game, as they are (they're plain HTML and JavaScript), at lab/ and
 * previews/. The build stops if one doesn't ask search engines to stay away, or if the lab doesn't list a preview, or if a
 * preview has no line at its top that leads back to the lab.
 */
function labPages(): Plugin {
  return {
    name: 'lab-pages',
    apply: 'build',
    writeBundle({ dir }) {
      const list = readFileSync('lab/pages.js', 'utf8')
      for (const { name } of readdirSync('previews', { withFileTypes: true }).filter((f) => f.isDirectory()))
        // (The statistics are linked from the lab's own numbers.)
        if (name !== 'stats' && !list.includes(`'../previews/${name}/index.html'`)) this.error(`previews/${name} isn't in the lab's list (lab/pages.js).`)
      for (const [, id] of list.matchAll(/\{ id: '([\w-]+)'/g))
        if (!existsSync(`lab/thumbs/${id}.webp`)) this.error(`lab/thumbs/${id}.webp is missing: npm run lab-thumbs -- ${id}`)
      for (const folder of ['lab', 'previews']) {
        for (const page of readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html')))
          if (!/<meta name="robots" content="noindex/.test(readFileSync(`${folder}/${page}`, 'utf8'))) this.error(`${folder}/${page} has no robots "noindex" tag (copy it from lab/index.html).`)
        cpSync(folder, `${dir}/${folder}`, { recursive: true })
      }
      for (const { name } of readdirSync('previews', { withFileTypes: true }).filter((f) => f.isDirectory())) {
        const page = `previews/${name}/index.html`
        const html = readFileSync(page, 'utf8')
        if (!/<p class="home"><a href="..\/..\/lab\/index.html">Lab<\/a> \/ [^<]+<!--build--><\/p>/.test(html)) this.error(`${page} has no line back to the lab at its top (copy it from previews/zoom-control/index.html).`)
        writeFileSync(`${dir}/${page}`, withBuild(html))
      }
    },
  }
}

/** Puts the build's number beside the published game (build.json), so a game that's still open can tell there's a newer one, and
 * whether the one it's running is too old to go on with (critical-update.json; src/newBuild.ts). */
function buildFile(): Plugin {
  return {
    name: 'build-file',
    apply: 'build',
    generateBundle() {
      const { safeFrom, why } = JSON.parse(readFileSync('critical-update.json', 'utf8'))
      if (!Number.isInteger(safeFrom)) this.error('critical-update.json: safeFrom must be a build number (0: none).')
      if (safeFrom > 0 && !(why?.en && why?.fr)) this.error('critical-update.json: "why" needs one sentence in English (en) and French (fr).')
      // (Published like that, no build would be safe.)
      if (process.env.CI && safeFrom > Number(buildNumber())) this.error(`critical-update.json: safeFrom is ${safeFrom}, but this is only build ${buildNumber()}.`)
      this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build: buildNumber(), ...(safeFrom > 0 && { safeFrom, why }) }) })
    },
  }
}

/**
 * The language files (src/lang/): takes the notes for translators out of the English, so players don't download
 * them, and makes the test language from it (docs/plans/localization.md).
 */
function languages(): Plugin {
  const english = 'src/lang/en.json'
  const test = 'virtual:test-language'
  return {
    name: 'languages',
    enforce: 'pre',
    transform(code, id) {
      // (The localization page reads the file as it is, notes too: ?raw.)
      if (!id.split('?')[0].endsWith(english) || id.endsWith('?raw')) return
      const texts = Object.entries(JSON.parse(code) as Record<string, { defaultMessage: string }>)
      return { code: JSON.stringify(Object.fromEntries(texts.map(([name, text]) => [name, text.defaultMessage]))), map: null }
    },
    resolveId: (id) => (id === test ? `\0${test}` : undefined),
    // (Made again when the English changes: the dev server would keep the old one.)
    configureServer(server) {
      server.watcher.on('change', (file) => {
        const made = server.moduleGraph.getModuleById(`\0${test}`)
        if (made && resolve(file) === resolve(english)) server.moduleGraph.invalidateModule(made)
      })
    },
    load(id) {
      if (id !== `\0${test}`) return
      const made = execFileSync(process.execPath, ['node_modules/@formatjs/cli/bin/formatjs', 'compile', english, '--ast', '--pseudo-locale', 'en-XA'])
      return `export default ${made.toString()}`
    },
  }
}

export default defineConfig({
  plugins: [react(), pageBuild(), buildFile(), labPages(), languages()],
  // The game, the tuning page, the manual and the localization page.
  build: { rollupOptions: { input: ['index.html', 'tuning.html', 'manual.html', 'localization.html'] } },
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
  optimizeDeps: { entries: ['index.html', 'tuning.html', 'manual.html', 'localization.html'] },
})
