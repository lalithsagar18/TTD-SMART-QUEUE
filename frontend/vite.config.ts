import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Writes sw.js with the list of files to keep on the phone: what every screen needs and the QR
// reader for gate phones. The control room's charts are kept only once someone has opened them.
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = new Set<string>()
      const take = (name: string) => {
        const part = bundle[name]
        if (files.has(name) || part?.type !== 'chunk') return
        files.add(name)
        part.viteMetadata?.importedCss.forEach((css) => files.add(css))
        part.imports.forEach(take)
      }
      for (const part of Object.values(bundle)) {
        if (part.type === 'chunk' && (part.isEntry || part.moduleIds.some((id) => id.includes('node_modules/jsqr/')))) take(part.fileName)
      }
      const shell = ['/', '/manifest.webmanifest', '/icons/icon-192.png', ...[...files].sort().map((file) => `/${file}`)]
      const template = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
      const version = createHash('sha256').update(template + shell.join()).digest('hex').slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: template.replace('__VERSION__', version).replace('__SHELL__', JSON.stringify(shell)) })
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), offlineShell()],
  server: {
    port: 5173,
    host: true,
    // the backend, when the two are run separately during development
    proxy: { '/api': { target: 'http://127.0.0.1:8000', ws: true } }
  }
})
