// Rasterizes the Liner Notes marks. Run with `npm run gen:liner-notes-icons` when a source SVG changes.
//
//   liner-notes-icon.svg → liner-notes-icon-192.png   (apple-touch-icon; the installed icon is the shared snowflake)
//   liner-notes-logo.svg → liner-notes-favicon-32.png (where the SVG favicon isn't read)
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'

const pub = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
for (const [from, to, size] of [['liner-notes-icon.svg', 'liner-notes-icon-192.png', 192], ['liner-notes-logo.svg', 'liner-notes-favicon-32.png', 32]]) {
  await sharp(resolve(pub, from), { density: 384 }).resize(size, size).png().toFile(resolve(pub, to))
  console.log('  ✓', to)
}
