// أدوات تقارير مشتركة: تصدير CSV وطباعة جدول (بدون مكتبات).
const q = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows.map((r) => r.map(q).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
  a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** يفتح نافذة طباعة بجدول بسيط (RTL حسب اللغة). */
export function printTable(title: string, head: string[], rows: (string | number)[][], dir: 'rtl' | 'ltr' = 'rtl') {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:system-ui,Arial;padding:16px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px 8px;text-align:start;font-size:13px}th{background:#eee}h2{margin:0 0 8px}small{color:#555}</style></head><body><h2>${esc(title)}</h2><small>${esc(new Date().toLocaleString())}</small><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=()=>setTimeout(()=>window.print(),200)</script></body></html>`);
  w.document.close(); return true;
}
