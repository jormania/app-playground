// Rasterizes the Marginalia marks. Run with `npm run gen:marginalia-icons` when a source SVG changes.
//
//   marginalia-icon.svg → marginalia-icon-192.png   (apple-touch-icon; the installed icon is the shared snowflake)
//   marginalia-logo.svg → marginalia-favicon-32.png (where the SVG favicon isn't read)
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'

const pub = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
for (const [from, to, size] of [['marginalia-icon.svg', 'marginalia-icon-192.png', 192], ['marginalia-logo.svg', 'marginalia-favicon-32.png', 32]]) {
  await sharp(resolve(pub, from), { density: 384 }).resize(size, size).png().toFile(resolve(pub, to))
  console.log('  ✓', to)
}
