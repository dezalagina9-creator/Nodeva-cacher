/** شعار نوديفا ون: حرف n شايل حرف o (دايرة برتقالي) وشريط باركود — الحروف جوه بعض زي "no" */
export const Mark = ({ size = 64, tile = true }: { size?: number; tile?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Nodeva One">
    {tile && <rect width="512" height="512" rx="116" fill="#0F4C5C" />}
    <g transform="translate(-18 0)">
      <g fill="none" stroke={tile ? '#F4F7F6' : '#0F4C5C'} strokeLinecap="round" strokeWidth="54"><path d="M158 372V196" /><path d="M158 262C158 168 354 168 354 262V372" /></g>
      <rect x="392" y="196" width="22" height="176" rx="11" fill={tile ? '#F4F7F6' : '#0F4C5C'} />
      <circle cx="256" cy="322" r="40" fill="#F2A33A" />
    </g>
  </svg>
);

/** لوجو متحرك: الـ n بيترسم، شريط الباركود بينزلق، والعملة بتقع وترتد (ضغط/تمدد) وبعدها لمعة بتعدّي. بيحترم "تقليل الحركة". */
export const AnimatedLogo = ({ size = 120, loop = false }: { size?: number; loop?: boolean }) => (
  <svg className={`alogo${loop ? ' loop' : ''}`} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Nodeva One">
    <defs>
      <linearGradient id="al-tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1B6B80" /><stop offset="1" stopColor="#0A3541" /></linearGradient>
      <radialGradient id="al-coin" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FFD38A" /><stop offset=".55" stopColor="#F2A33A" /><stop offset="1" stopColor="#C97A12" /></radialGradient>
      <linearGradient id="al-shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <clipPath id="al-clip"><rect width="512" height="512" rx="116" /></clipPath>
    </defs>
    <g className="al-tile"><rect width="512" height="512" rx="116" fill="url(#al-tile)" /><rect x="6" y="6" width="500" height="500" rx="110" fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="3" /></g>
    <g transform="translate(-18 0)">
      <g fill="none" stroke="#F4F7F6" strokeLinecap="round" strokeWidth="54">
        <path className="al-stem" pathLength="1" d="M158 372V196" /><path className="al-arch" pathLength="1" d="M158 262C158 168 354 168 354 262V372" />
      </g>
      <rect className="al-bar" x="392" y="196" width="22" height="176" rx="11" fill="#F4F7F6" />
      <ellipse className="al-shadow" cx="256" cy="372" rx="34" ry="7" fill="#000" opacity=".25" />
      <g className="al-coinwrap"><g className="al-coin"><circle cx="256" cy="322" r="40" fill="url(#al-coin)" /><circle cx="256" cy="322" r="30" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="3" /></g></g>
    </g>
    <g clipPath="url(#al-clip)"><rect className="al-shine" x="-200" y="-40" width="140" height="600" fill="url(#al-shine)" transform="skewX(-20)" /></g>
  </svg>
);
