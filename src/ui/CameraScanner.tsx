import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
/** مسح بالكاميرا (BarcodeDetector). لو الجهاز مش داعمها بنقول بوضوح */
export default function CameraScanner({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const v = useRef<HTMLVideoElement>(null); const [err, setErr] = useState('');
  useEffect(() => {
    let stop = false; let stream: MediaStream | null = null; let stopZx: (() => void) | null = null;
    (async () => {
      try {
        if (!('BarcodeDetector' in window)) {   // آيفون/متصفحات من غير BarcodeDetector: قارئ JS بديل (EAN/Code128/QR)
          const rd = new BrowserMultiFormatReader(); let last2 = ''; let lt = 0;
          const ctl = await rd.decodeFromVideoDevice(undefined, v.current!, (r) => { const c = r?.getText(); if (c && (c !== last2 || Date.now() - lt > 1500)) { last2 = c; lt = Date.now(); onCode(c); } });
          if (stop) ctl.stop(); else stopZx = () => ctl.stop(); return;
        }
        const det = new (window as any).BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.current!.srcObject = stream; await v.current!.play();
        let last = ''; let lastT = 0;
        const tick = async () => { if (stop) return; try { const r = await det.detect(v.current!); const c = r[0]?.rawValue; if (c && (c !== last || Date.now() - lastT > 1500)) { last = c; lastT = Date.now(); onCode(c); } } catch { /* */ } setTimeout(tick, 200); };
        tick();
      } catch (e: any) { setErr(e.message || 'تعذّر فتح الكاميرا. اسمح للتطبيق باستخدام الكاميرا.'); }
    })();
    return () => { stop = true; stopZx?.(); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (<div className="card"><video ref={v} playsInline muted style={{ width: '100%', borderRadius: 8 }} />{err && <div className="msg">{err}</div>}<button onClick={onClose}>إغلاق الكاميرا</button></div>);
}
