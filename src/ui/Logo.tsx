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
