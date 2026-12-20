import { useEffect, useRef } from 'react';
import { wedgeInit, wedgeKey } from '../core';
/** يلتقط قراءات قارئ الباركود (لوحة مفاتيح وهمية) في أي مكان بالشاشة، حتى لو مفيش خانة متفعّلة */
export const useWedge = (onCode: (c: string) => void, active = true) => {
  const st = useRef(wedgeInit()); const cb = useRef(onCode); cb.current = onCode;
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => { const r = wedgeKey(st.current, e.key, e.timeStamp || Date.now()); st.current = r.next; if (r.code) { const t = e.target as HTMLElement; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) (t as HTMLInputElement).value = ''; e.preventDefault(); cb.current(r.code); } };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  }, [active]);
};
