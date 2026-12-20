// استقبال بصمات الأجهزة المتوافقة مع بروتوكول ADMS / iClock (ZKTeco وكتير من الأجهزة المتوافقة).
// بيتنشر كـ Edge Function بدون JWT (الأجهزة مش بتبعت مفاتيح). الجهاز لازم يكون مسجّل بالرقم التسلسلي، وغير ذلك بيتحط في «بانتظار الاعتماد».
import { createClient } from 'jsr:@supabase/supabase-js@2';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const pad = (n: number) => String(n).padStart(2, '0');
const norm = (s: string) => { const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s.trim()); return m ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])} ${pad(+m[4])}:${m[5]}:${m[6] || '00'}` : null; };
Deno.serve(async (req) => {
  const url = new URL(req.url); const sn = url.searchParams.get('SN') || ''; const path = url.pathname;
  const text = (s: string) => new Response(s, { headers: { 'content-type': 'text/plain' } });
  if (!sn) return text('OK');
  const { data: dev } = await admin.from('att_devices').select('id,tenant_id,branch_id').eq('serial_no', sn).maybeSingle();
  if (!dev) { await admin.from('att_pending_devices').upsert({ serial_no: sn, last_seen: new Date().toISOString(), ip: req.headers.get('x-forwarded-for') || null }); return text('OK'); }
  await admin.from('att_devices').update({ last_seen: new Date().toISOString() }).eq('id', dev.id);
  if (req.method === 'GET' && path.endsWith('/cdata')) return text(`GET OPTION FROM: ${sn}\nStamp=9999\nOPLOGStamp=9999\nErrorDelay=60\nDelay=30\nTransTimes=00:00;14:00\nTransInterval=1\nTransFlag=1111000000\nRealtime=1\nEncrypt=0\n`);
  if (req.method === 'POST' && path.endsWith('/cdata') && (url.searchParams.get('table') || '').toUpperCase() === 'ATTLOG') {
    const body = await req.text(); const rows = [] as Record<string, unknown>[];
    for (const line of body.split(/\r?\n/)) { const c = line.split('\t'); if (c.length < 2) continue; const ts = norm(c[1]); if (!c[0].trim() || !ts) continue; rows.push({ tenant_id: dev.tenant_id, branch_id: dev.branch_id, pin: c[0].trim(), ts, source: 'device', device_id: dev.id }); }
    if (rows.length) {
      const pins = [...new Set(rows.map((r) => r.pin as string))]; const { data: emps } = await admin.from('employees').select('id,fingerprint_pin').eq('tenant_id', dev.tenant_id).in('fingerprint_pin', pins);
      const by = new Map((emps || []).map((e: any) => [e.fingerprint_pin, e.id])); rows.forEach((r) => { r.employee_id = by.get(r.pin as string) || null; });
      await admin.from('att_logs').upsert(rows, { onConflict: 'tenant_id,pin,ts', ignoreDuplicates: true });
    }
    return text(`OK: ${rows.length}`);
  }
  return text('OK');
});
