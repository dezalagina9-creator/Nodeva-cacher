import { useEffect, useState } from 'react';
import { db, loadCfg } from './cloud';
import type { Ctx } from './session';
interface S { is_prepaid_enabled: boolean; active_gateway: string; paymob_api_key: string; paymob_integration_id: string; paymob_iframe_id: string; paymob_hmac_secret: string; kashier_merchant_id: string; kashier_api_key: string; kashier_mode: string; instapay_address: string; mobile_wallet_number: string }
const E: S = { is_prepaid_enabled: false, active_gateway: 'manual_transfer', paymob_api_key: '', paymob_integration_id: '', paymob_iframe_id: '', paymob_hmac_secret: '', kashier_merchant_id: '', kashier_api_key: '', kashier_mode: 'live', instapay_address: '', mobile_wallet_number: '' };
function Secret({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false);
  return (<label>{label}<div className="row"><input dir="ltr" autoComplete="off" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} style={{ flex: 1 }} /><button type="button" onClick={() => setShow(!show)}>{show ? 'إخفاء' : 'إظهار'}</button></div></label>);
}
const Plain = ({ label, value, onChange, ltr = true, ph }: { label: string; value: string; onChange: (v: string) => void; ltr?: boolean; ph?: string }) => <label>{label}<input dir={ltr ? 'ltr' : undefined} autoComplete="off" placeholder={ph} value={value} onChange={(e) => onChange(e.target.value)} /></label>;
/** إعدادات استقبال المدفوعات: الفلوس بتروح مباشرة لحساب التاجر في بوابته أو محفظته، والمنصة مش وسيط. المفاتيح بتتقرا من السيرفر بس وقت الدفع. */
export default function PaymentSettings({ ctx }: { ctx: Ctx }) {
  const tid = ctx.profile.tenant_id!; const [s, setS] = useState<S | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { db().from('store_payment_settings').select('*').eq('tenant_id', tid).maybeSingle().then(({ data }) => { const d: any = data || {}; const o: any = { ...E }; Object.keys(E).forEach((k) => { if (d[k] != null) o[k] = d[k]; }); setS(o); }); }, [tid]);
  if (!s) return <div className="card">جاري التحميل…</div>;
  const set = (k: keyof S, v: any) => setS({ ...s, [k]: v });
  const hook = `${(loadCfg()?.url || '').replace(/\/$/, '')}/functions/v1/payment-webhook?g=paymob`;
  const save = async () => {
    setMsg(''); setBusy(true); const row: any = { tenant_id: tid, updated_at: new Date().toISOString() }; (Object.keys(E) as (keyof S)[]).forEach((k) => { const v: any = s[k]; row[k] = typeof v === 'string' ? (v.trim() || (k === 'kashier_mode' || k === 'active_gateway' ? v : null)) : v; });
    const { error } = await db().from('store_payment_settings').upsert(row, { onConflict: 'tenant_id' }); setBusy(false); setMsg(error ? error.message : 'اتحفظ');
  };
  return (<div className="card"><h3>إعدادات استقبال المدفوعات</h3>
    <div className="msg">اربط حسابك الخاص في بوابات الدفع المعتمدة لاستقبال مدفوعات عملائك مباشرة في حسابك البنكي أو محفظتك دون أي وسيط.</div>
    <label><input type="checkbox" checked={s.is_prepaid_enabled} onChange={(e) => set('is_prepaid_enabled', e.target.checked)} /> فعّل الدفع المسبق للعملاء</label>
    <label>البوابة المفعّلة<select value={s.active_gateway} onChange={(e) => set('active_gateway', e.target.value)}><option value="manual_transfer">التحويل المباشر فقط</option><option value="kashier">كاشير (Kashier)</option><option value="paymob">باي موب (Paymob)</option><option value="both">كاشير وباي موب معًا</option></select></label>
    <div className="card" style={{ background: 'var(--soft)' }}><h4>بوابة كاشير (Kashier)</h4><p>لاستقبال المدفوعات بالبطاقات والمحافظ تلقائياً، قم بإنشاء حساب تاجر على منصة <b>Kashier (kashier.io)</b> ثم انسخ البيانات من لوحة تحكم كاشير (قسم API Keys):</p>
      <Plain label="معرف التاجر في كاشير (Kashier Merchant ID)" value={s.kashier_merchant_id} onChange={(v) => set('kashier_merchant_id', v)} ph="MID-123-123" />
      <Secret label="مفتاح الربط السري لكاشير (Kashier API Key)" value={s.kashier_api_key} onChange={(v) => set('kashier_api_key', v)} />
      <label>وضع كاشير<select value={s.kashier_mode} onChange={(e) => set('kashier_mode', e.target.value)}><option value="live">فعلي (Live)</option><option value="test">تجريبي (Test)</option></select></label></div>
    <div className="card" style={{ background: 'var(--soft)' }}><h4>بوابة باي موب (Paymob)</h4><p>لاستقبال المدفوعات عبر منصة <b>Paymob (paymob.com)</b>، سجل حساب تاجر وانسخ البيانات من لوحة تحكم Paymob (قسم Settings &amp; Developers):</p>
      <Secret label="مفتاح الربط العام لـ Paymob (Paymob API Key)" value={s.paymob_api_key} onChange={(v) => set('paymob_api_key', v)} />
      <Plain label="رقم التكامل لـ Paymob (Paymob Integration ID)" value={s.paymob_integration_id} onChange={(v) => set('paymob_integration_id', v)} />
      <Plain label="رقم إطار الدفع لـ Paymob (Paymob iFrame ID)" value={s.paymob_iframe_id} onChange={(v) => set('paymob_iframe_id', v)} />
      <Secret label="مفتاح الأمان للتحقق من الدفع (Paymob HMAC Secret)" value={s.paymob_hmac_secret} onChange={(v) => set('paymob_hmac_secret', v)} />
      <small>مهم: في لوحة Paymob ضيف الرابط ده في خانة «Transaction processed callback» لتكامل الدفع بتاعك:</small><input readOnly dir="ltr" value={hook} onFocus={(e) => e.currentTarget.select()} /><button type="button" onClick={() => navigator.clipboard?.writeText(hook).then(() => setMsg('اتنسخ'), () => setMsg('انسخ الرابط يدويًا'))}>نسخ الرابط</button></div>
    <div className="card" style={{ background: 'var(--soft)' }}><h4>التحويل المباشر (InstaPay والمحافظ الإلكترونية، بدون بوابة دفع)</h4><p>في حال عدم وجود حساب في Paymob أو Kashier، أضف بياناتك لاستقبال التحويلات مباشرة مع إلزام المشتري برفع صورة الإيصال:</p>
      <Plain label="عنوان الدفع اللحظي إنستا باي (InstaPay Address - مثال: name@instapay)" value={s.instapay_address} onChange={(v) => set('instapay_address', v)} ph="name@instapay" />
      <Plain label="رقم المحفظة الإلكترونية (فودافون كاش / اتصالات / أورنج كاش)" value={s.mobile_wallet_number} onChange={(v) => set('mobile_wallet_number', v)} ph="01xxxxxxxxx" /></div>
    {msg && <div className="msg">{msg}</div>}<button className="pay" disabled={busy} onClick={save}>{busy ? '…' : 'حفظ'}</button></div>);
}
