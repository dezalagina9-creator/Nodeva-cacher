// يستقبل تأكيد الدفع من Kashier / Paymob، ويتحقق من التوقيع بمفتاح التاجر صاحب الطلب، وبعدين بس يعلّم الطلب «مدفوع».
import { createClient } from 'jsr:@supabase/supabase-js@2';
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const hmac = async (hash: 'SHA-256' | 'SHA-512', key: string, msg: string) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); };
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const get = (o: any, p: string) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const PAYMOB_KEYS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'];
Deno.serve(async (req) => {
  const url = new URL(req.url); const g = url.searchParams.get('g'); const ok = () => new Response(null, { status: 200 }); const bad = (s = 400) => new Response(null, { status: s });
  if (req.method !== 'POST') return bad(405);
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json();
    let ref = '', paid = false, amountOk = false, txn = ''; let secret = '';
    const loadOrder = async (r: string) => { const id = (r.match(UUID) || [])[0]; if (!id) return null; const { data: o } = await sb.from('rest_orders').select('id,tenant_id,total,payment_status').eq('id', id).maybeSingle(); if (!o) return null; const { data: s } = await sb.from('store_payment_settings').select('*').eq('tenant_id', o.tenant_id).maybeSingle(); return s ? { o, s } : null; };
    if (g === 'kashier') {
      const d = body?.data; if (!d || !Array.isArray(d.signatureKeys)) return bad();
      ref = String(d.merchantOrderId ?? ''); const x = await loadOrder(ref); if (!x || !x.s.kashier_api_key) return bad(404);
      const payload = [...d.signatureKeys].sort().map((k: string) => `${k}=${encodeURIComponent(String(d[k]))}`).join('&');
      const sig = (req.headers.get('x-kashier-signature') || '').toLowerCase();
      if (!same(sig, await hmac('SHA-256', x.s.kashier_api_key, payload))) return bad(401);
      if (x.o.payment_status === 'paid') return bad(409);
      paid = String(d.status).toUpperCase() === 'SUCCESS'; amountOk = Math.round(Number(d.amount) * 100) === Number(x.o.total); txn = String(d.transactionId ?? ''); if (paid && amountOk && String(d.currency || 'EGP').toUpperCase() === 'EGP') { await sb.from('rest_orders').update({ payment_status: 'paid', payment_method: 'kashier', pay_ref: txn, updated_at: new Date().toISOString() }).eq('id', x.o.id).neq('payment_status', 'paid'); }
      return ok();
    }
    if (g === 'paymob') {
      const obj = body?.obj; const h = (url.searchParams.get('hmac') || '').toLowerCase(); if (!obj || !h) return bad();
      ref = String(obj?.order?.merchant_order_id ?? ''); const x = await loadOrder(ref); if (!x || !x.s.paymob_hmac_secret) return bad(404);
      secret = x.s.paymob_hmac_secret; const str = PAYMOB_KEYS.map((k) => String(get(obj, k) ?? '')).join('');
      if (!same(h, await hmac('SHA-512', secret, str))) return bad(401);
      if (x.o.payment_status === 'paid') return ok();
      paid = obj.success === true && obj.pending === false && obj.is_voided === false && obj.is_refunded === false && obj.error_occured === false; amountOk = Number(obj.amount_cents) === Number(x.o.total) && String(obj.currency).toUpperCase() === 'EGP'; txn = String(obj.id ?? '');
      if (paid && amountOk) await sb.from('rest_orders').update({ payment_status: 'paid', payment_method: 'paymob', pay_ref: txn, updated_at: new Date().toISOString() }).eq('id', x.o.id).neq('payment_status', 'paid');
      return ok();
    }
    return bad();
  } catch (e) { console.error('webhook_error', String((e as Error).message)); return bad(500); }
});
