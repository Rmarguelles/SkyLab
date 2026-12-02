// Turns the Vite build in dist/ into one self-contained HTML file,
// dist/SkyLab.html, that opens by double-clicking (no server needed).
// The script and stylesheet are inlined; the favicon is already a data: URL.
// Run with `npm run build:single`.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = join(import.meta.dirname, '..', 'dist')
const read = (href) => readFileSync(join(dist, href.replace(/^\//, '')), 'utf8')

let html = readFileSync(join(dist, 'index.html'), 'utf8')

html = html.replace(
  /<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g,
  // Inline module scripts are still deferred, so placement in <head> is fine.
  (_, src) => `<script type="module">${read(src).replace(/<\/script/gi, '<\\/script')}</script>`,
)
html = html.replace(
  /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g,
  (_, href) => `<style>${read(href).replace(/<\/style/gi, '<\\/style')}</style>`,
)

// Anything still pointing at a built file would break when the HTML is shared alone.
const leftover = html.match(/(?:src|href)="\/?assets\/[^"]*"/)
if (leftover) {
  console.error(`build-single: unresolved asset reference ${leftover[0]}`)
  process.exit(1)
}

const out = join(dist, 'SkyLab.html')
writeFileSync(out, html)
console.log(`build-single: wrote ${out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} kB)`)
