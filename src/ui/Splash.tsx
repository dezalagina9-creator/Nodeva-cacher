import { useEffect } from 'react';
/** شاشة الافتتاح: أجزاء اللوجو تتجمّع من أماكن متفرقة، حلقة تتمدد، اللوجو يطلع فوق، والاسم يتبني حرف حرف (زي فيديو المرجع). بتتخطى بلمسة. */
export default function Splash({ onDone, ms = 3400 }: { onDone: () => void; ms?: number }) {
  useEffect(() => { const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; const id = setTimeout(onDone, reduce ? 600 : ms); return () => clearTimeout(id); }, []);
  const word = 'Nodeva'.split('');
  return (<div className="sp" role="img" aria-label="Nodeva One" onClick={onDone}>
    <div className="sp-icon"><svg viewBox="0 0 512 512" width="100%" height="100%" aria-hidden="true"><g transform="translate(-18 0)">
      <circle className="sp-ring" cx="256" cy="286" r="150" fill="none" stroke="#F4F7F6" strokeWidth="3" />
      <circle className="sp-ring r2" cx="256" cy="286" r="150" fill="none" stroke="#F2A33A" strokeWidth="3" />
      <g fill="none" stroke="#F4F7F6" strokeLinecap="round" strokeWidth="54">
        <path className="sp-p" style={{ ['--fx' as any]: '-170px', ['--fy' as any]: '-120px', ['--fr' as any]: '-70deg' }} d="M158 372V196" />
        <path className="sp-p" style={{ ['--fx' as any]: '60px', ['--fy' as any]: '-210px', ['--fr' as any]: '55deg', animationDelay: '.12s' }} d="M158 262C158 168 354 168 354 262V372" />
      </g>
      <rect className="sp-p" style={{ ['--fx' as any]: '210px', ['--fy' as any]: '40px', ['--fr' as any]: '90deg', animationDelay: '.24s' }} x="392" y="196" width="22" height="176" rx="11" fill="#F4F7F6" />
      <circle className="sp-p" style={{ ['--fx' as any]: '-40px', ['--fy' as any]: '260px', ['--fr' as any]: '0deg', animationDelay: '.36s' }} cx="256" cy="322" r="40" fill="#F2A33A" />
    </g></svg></div>
    <div className="sp-word" dir="ltr" aria-hidden="true"><span className="sp-latin">{word.map((c, i) => <span key={i} className="sp-ch" style={{ ['--i' as any]: i }}><i>{c}</i></span>)}<span className="sp-ch one" style={{ ['--i' as any]: word.length + 1 }}><i>&nbsp;One</i></span></span></div>
    <div className="sp-ar">نوديفا ون</div>
    <div className="sp-skip">المس للتخطي</div>
  </div>);
}
