/**
 * The room is lit by the record: a cover gives two hues (src/shared/coverLight.ts), and the glow behind the
 * page, the meters and the bar an album has on the first screen are taken from them.
 */
import * as cover from '../../shared/coverLight'

export { DARKNESS, oklch, type Light } from '../../shared/coverLight'
/** Orange says "this needs you" (palette.css), so no record may light the room in it: it leans to rose or to gold. */
export const notOrange = (h: number) => (h > 14 && h < 72 ? (h < 36 ? 10 : 80) : h)
export const lightFrom = (px: ArrayLike<number>) => cover.lightFrom(px, notOrange)
export const lightOfInks = (a: string, b: string) => cover.lightOfInks(a, b, notOrange)
export const lookAt = (source: CanvasImageSource) => cover.lookAt(source, notOrange)
export const lookInto = (blob: Blob) => cover.lookInto(blob, notOrange)
