import { useEffect } from 'react';
import { parseAdmsAttlog } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
/** جسر البصمة: نسخة ويندوز بتستقبل بصمات الجهاز على الشبكة المحلية وتبعتها لقاعدة البيانات بحساب المستخدم المسجّل دخوله */
export const hasBridge = (): boolean => !!(window as any).nodevaBridge;
export const bridgeInfo = (): Promise<{ port: number; ips: string[] }> => (window as any).nodevaBridge.info();
export const pendingSerials = new Map<string, number>();
const notify = () => window.dispatchEvent(new Event('adms-pending'));
export const useAdmsBridge = (ctx: Ctx | null) => {
  useEffect(() => {
    const br = (window as any).nodevaBridge; if (!br || !ctx?.profile.tenant_id) return;
    const tenant = ctx.profile.tenant_id; let devs = new Map<string, any>(); let emps = new Map<string, any>(); let at = 0;
    const refresh = async () => { if (Date.now() - at < 30000) return; at = Date.now(); const d = await db().from('att_devices').select('id,serial_no,branch_id').eq('tenant_id', tenant); devs = new Map((d.data || []).filter((x: any) => x.serial_no).map((x: any) => [x.serial_no, x])); const e = await db().from('employees').select('id,fingerprint_pin,branch_id').eq('tenant_id', tenant); emps = new Map((e.data || []).filter((x: any) => x.fingerprint_pin).map((x: any) => [x.fingerprint_pin, x])); };
    br.onAdms(async (m: { sn: string; body?: string; hello?: boolean }) => {
      try {
        await refresh(); const dev = devs.get(m.sn);
        if (!dev) { if (!pendingSerials.has(m.sn)) { pendingSerials.set(m.sn, Date.now()); notify(); } return; }
        await db().from('att_devices').update({ last_seen: new Date().toISOString() }).eq('id', dev.id);
        if (!m.body) return; const rows = parseAdmsAttlog(m.body).map((p) => ({ tenant_id: tenant, branch_id: dev.branch_id, employee_id: emps.get(p.pin)?.id || null, pin: p.pin, ts: p.ts, source: 'device', device_id: dev.id }));
        if (rows.length) await db().from('att_logs').upsert(rows, { onConflict: 'tenant_id,pin,ts', ignoreDuplicates: true });
      } catch { /* هيتبعت تاني في الإرسال الجاي من الجهاز */ }
    });
  }, [ctx?.profile.tenant_id]);
};
