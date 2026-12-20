import { useEffect, useRef, useState } from 'react';
/** مسح بالكاميرا (BarcodeDetector). لو الجهاز مش داعمها بنقول بوضوح */
export default function CameraScanner({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const v = useRef<HTMLVideoElement>(null); const [err, setErr] = useState('');
  useEffect(() => {
    let stop = false; let stream: MediaStream | null = null;
    (async () => {
      try {
        if (!('BarcodeDetector' in window)) throw new Error('الكاميرا مش بتقرأ الباركود على الجهاز ده. استخدم قارئ باركود أو اكتب الكود.');
        const det = new (window as any).BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.current!.srcObject = stream; await v.current!.play();
        let last = ''; let lastT = 0;
        const tick = async () => { if (stop) return; try { const r = await det.detect(v.current!); const c = r[0]?.rawValue; if (c && (c !== last || Date.now() - lastT > 1500)) { last = c; lastT = Date.now(); onCode(c); } } catch { /* */ } setTimeout(tick, 200); };
        tick();
      } catch (e: any) { setErr(e.message || 'تعذّر فتح الكاميرا. اسمح للتطبيق باستخدام الكاميرا.'); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (<div className="card"><video ref={v} playsInline muted style={{ width: '100%', borderRadius: 8 }} />{err && <div className="msg">{err}</div>}<button onClick={onClose}>إغلاق الكاميرا</button></div>);
}
