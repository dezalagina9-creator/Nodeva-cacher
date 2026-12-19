// بناء أوامر ESC/POS. العربي بيتحول لصورة (Raster) في طبقة الواجهة لأن الطابعات مش بتدعم كل الخطوط؛ هنا بنجهّز الأوامر الأساسية والـ QR وفتح الدرج.
const ESC = 0x1b, GS = 0x1d;
export class EscPos {
  private b: number[] = [];
  init() { this.b.push(ESC, 0x40); return this; }
  align(a: 'l' | 'c' | 'r') { this.b.push(ESC, 0x61, a === 'l' ? 0 : a === 'c' ? 1 : 2); return this; }
  bold(on: boolean) { this.b.push(ESC, 0x45, on ? 1 : 0); return this; }
  size(w: number, h: number) { this.b.push(GS, 0x21, ((w - 1) << 4) | (h - 1)); return this; }
  text(s: string) { for (const ch of s) { const c = ch.charCodeAt(0); this.b.push(c < 128 ? c : 0x3f); } return this; }
  line(s = '') { return this.text(s).feed(1); }
  feed(n: number) { for (let i = 0; i < n; i++) this.b.push(0x0a); return this; }
  cut() { this.b.push(GS, 0x56, 0x42, 0x00); return this; }
  /** فتح درج النقدية (دبوس 2) */
  drawer() { this.b.push(ESC, 0x70, 0x00, 0x19, 0xfa); return this; }
  qr(data: string, moduleSize = 6) {
    const d = Array.from(new TextEncoder().encode(data)); const n = d.length + 3;
    this.b.push(GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0); this.b.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, moduleSize);
    this.b.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31); this.b.push(GS, 0x28, 0x6b, n & 255, n >> 8, 0x31, 0x50, 0x30, ...d);
    this.b.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30); return this;
  }
  /** صورة أحادية (1 بت لكل بكسل) بعرض مضاعف 8 — لطباعة العربي */
  raster(bits: Uint8Array, widthPx: number, heightPx: number) {
    const bw = Math.ceil(widthPx / 8); this.b.push(GS, 0x76, 0x30, 0, bw & 255, bw >> 8, heightPx & 255, heightPx >> 8); this.b.push(...bits); return this;
  }
  bytes(): Uint8Array { return Uint8Array.from(this.b); }
}
/** تحويل نص عربي مرسوم على canvas إلى raster: بيستقبل بيانات RGBA وبيرجع bits */
export const rgbaToBits = (rgba: Uint8ClampedArray | number[], w: number, h: number): Uint8Array => {
  const bw = Math.ceil(w / 8); const out = new Uint8Array(bw * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const lum = 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]; if (lum < 128 && rgba[i + 3] > 40) out[y * bw + (x >> 3)] |= 0x80 >> (x & 7); }
  return out;
};
