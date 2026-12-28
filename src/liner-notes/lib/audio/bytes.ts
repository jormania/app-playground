/**
 * Reads a file a piece at a time. The player hangs on a USB cable: a reading of 1,500 tracks takes
 * seconds when each costs a few kilobytes, and minutes when each is read whole.
 */
export class Bytes {
  private from = 0
  private held: Uint8Array = new Uint8Array(0)
  readonly size: number
  constructor(private readonly blob: Blob, private readonly chunk = 32 * 1024) { this.size = blob.size }

  async at(offset: number, length: number): Promise<Uint8Array> {
    const end = Math.min(this.size, offset + length)
    if (offset < 0 || offset >= end) return new Uint8Array(0)
    if (offset < this.from || end > this.from + this.held.length) {
      const until = Math.min(this.size, Math.max(end, offset + this.chunk))
      this.held = new Uint8Array(await this.blob.slice(offset, until).arrayBuffer())
      this.from = offset
    }
    return this.held.subarray(offset - this.from, end - this.from)
  }
}

export const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]
export const u24 = (b: Uint8Array, i: number) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]
export const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
export const u32le = (b: Uint8Array, i: number) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0
/** ID3's sizes keep the top bit of each byte clear. */
export const syncsafe = (b: Uint8Array, i: number) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f)
export const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
