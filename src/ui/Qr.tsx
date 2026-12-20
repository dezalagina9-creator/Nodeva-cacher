import qrcode from 'qrcode-generator';
/** QR كـ SVG (بيطبع نضيف وبيتحمّل من غير مكتبة صور) */
export const qrSvg = (text: string, px = 220): string => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }).replace('<svg ', `<svg width="${px}" height="${px}" `); };
export default function Qr({ text, size = 200 }: { text: string; size?: number }) { return <div style={{ width: size, height: size, background: '#fff' }} dangerouslySetInnerHTML={{ __html: qrSvg(text, size) }} />; }
