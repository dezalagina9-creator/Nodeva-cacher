// بديل: Cloudflare Worker يمرّر /iclock/* لدالة Supabase (الأجهزة بتنادي على /iclock/cdata)
export default { async fetch(req) { const u = new URL(req.url); const t = 'https://vkauznevqsxwbwwlaptv.supabase.co/functions/v1' + u.pathname + u.search; return fetch(t, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body }); } };
