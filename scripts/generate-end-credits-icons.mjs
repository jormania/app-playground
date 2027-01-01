// Rasterizes the End Credits marks. Run with `npm run gen:end-credits-icons` when a source SVG changes.
//
//   end-credits-icon.svg → end-credits-icon-192.png   (apple-touch-icon; the installed icon is the shared snowflake)
//   end-credits-logo.svg → end-credits-favicon-32.png (where the SVG favicon isn't read)
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'

const pub = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
for (const [from, to, size] of [['end-credits-icon.svg', 'end-credits-icon-192.png', 192], ['end-credits-logo.svg', 'end-credits-favicon-32.png', 32]]) {
  await sharp(resolve(pub, from), { density: 384 }).resize(size, size).png().toFile(resolve(pub, to))
  console.log('  ✓', to)
}
