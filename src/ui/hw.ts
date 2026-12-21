import { getLang, trText } from './i18n';
// طبقة الأجهزة: قارئ باركود + طابعات. كل نقل (Serial / USB / Bluetooth) اختياري حسب إمكانيات المتصفح/الجهاز.
export type Kind = 'serial' | 'usb' | 'bluetooth' | 'browser';
export interface Transport { kind: Kind; name: string; send(bytes: Uint8Array): Promise<void>; close(): Promise<void> }
export interface HwSettings { receiptWidth: 58 | 80; labelLang: 'TSPL' | 'ZPL'; labelW: number; labelH: number; autoPrint: boolean; storeName: string; footer: string; baud: number }
const SK = 'nodeva-hw';
export const defaultHw: HwSettings = { receiptWidth: 80, labelLang: 'TSPL', labelW: 40, labelH: 30, autoPrint: false, storeName: '', footer: 'شكراً لزيارتكم', baud: 9600 };
export const loadHw = (): HwSettings => { try { return { ...defaultHw, ...JSON.parse(localStorage.getItem(SK) || '{}') }; } catch { return defaultHw; } };
export const saveHw = (s: HwSettings) => { try { localStorage.setItem(SK, JSON.stringify(s)); } catch { /* ignore */ } };
const nav = navigator as any;
export const support = { serial: !!nav.serial, usb: !!nav.usb, bluetooth: !!nav.bluetooth, camera: !!(navigator.mediaDevices?.getUserMedia), detector: 'BarcodeDetector' in window };

const chunks = (b: Uint8Array, n: number) => { const o: Uint8Array[] = []; for (let i = 0; i < b.length; i += n) o.push(b.slice(i, i + n)); return o; };
export const connectSerial = async (baud: number): Promise<Transport> => {
  const port = await nav.serial.requestPort(); await port.open({ baudRate: baud }); const w = port.writable.getWriter();
  return { kind: 'serial', name: 'منفذ COM / USB-Serial', send: async (b) => { await w.write(b); }, close: async () => { try { w.releaseLock(); await port.close(); } catch { /* */ } } };
};
export const connectUsb = async (): Promise<Transport> => {
  const dev = await nav.usb.requestDevice({ filters: [] }); await dev.open(); if (!dev.configuration) await dev.selectConfiguration(1);
  let ifc = -1, ep = -1; for (const i of dev.configuration.interfaces) for (const a of i.alternates) for (const e of a.endpoints) if (e.direction === 'out' && e.type === 'bulk' && ep < 0) { ifc = i.interfaceNumber; ep = e.endpointNumber; }
  if (ep < 0) throw new Error('الجهاز مفيهوش مخرج طباعة'); await dev.claimInterface(ifc);
  return { kind: 'usb', name: dev.productName || 'طابعة USB', send: async (b) => { for (const c of chunks(b, 4096)) await dev.transferOut(ep, c); }, close: async () => { try { await dev.close(); } catch { /* */ } } };
};
export const connectBluetooth = async (): Promise<Transport> => {
  const dev = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '0000fee7-0000-1000-8000-00805f9b34fb'] });
  const srv = await dev.gatt.connect(); let ch: any = null;
  for (const s of await srv.getPrimaryServices()) { for (const c of await s.getCharacteristics()) if (c.properties.write || c.properties.writeWithoutResponse) { ch = c; break; } if (ch) break; }
  if (!ch) throw new Error('الجهاز مفيهوش خاصية كتابة. غالباً طابعة بلوتوث كلاسيك مش BLE.');
  return { kind: 'bluetooth', name: dev.name || 'طابعة بلوتوث', send: async (b) => { for (const c of chunks(b, 100)) { await (ch.properties.writeWithoutResponse ? ch.writeValueWithoutResponse(c) : ch.writeValue(c)); await new Promise((r) => setTimeout(r, 20)); } }, close: async () => { try { srv.disconnect(); } catch { /* */ } } };
};
/** تنفيذ طباعة HTML بمقاس الورق (إطار مخفي ثم نافذة الطباعة): بيشتغل على الكمبيوتر وأغلب المتصفحات */
export const printHtml = (html0: string, pageCss: string): void => {
  const en = getLang() === 'en'; const html = en ? trText(html0) : html0;
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentDocument!; d.open(); d.write(`<!doctype html><html dir="${en ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><style>@page{${pageCss}}body{margin:0;font-family:system-ui,Tahoma,sans-serif}</style></head><body>${html}</body></html>`); d.close();
  setTimeout(() => { try { f.contentWindow!.focus(); f.contentWindow!.print(); } finally { setTimeout(() => f.remove(), 2000); } }, 300);
};
export const downloadBytes = (name: string, bytes: Uint8Array | string, type = 'application/octet-stream') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type })); a.download = name; a.click(); };
/** قارئ باركود على منفذ COM (للقارئات اللي بتشتغل Serial) */
export const connectSerialScanner = async (baud: number, onCode: (c: string) => void): Promise<() => void> => {
  const port = await nav.serial.requestPort(); await port.open({ baudRate: baud }); const r = port.readable.getReader(); let stop = false; let buf = ''; const dec = new TextDecoder();
  (async () => { while (!stop) { const { value, done } = await r.read(); if (done) break; buf += dec.decode(value); let i; while ((i = buf.search(/[\r\n]/)) >= 0) { const c = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (c) onCode(c); } } })();
  return () => { stop = true; try { r.cancel(); port.close(); } catch { /* */ } };
};
/** الأجهزة المتصلة في الجلسة الحالية */
export const dev: { receipt: Transport | null; label: Transport | null } = { receipt: null, label: null };
export const connect = (k: Kind, baud: number): Promise<Transport> => (k === 'serial' ? connectSerial(baud) : k === 'usb' ? connectUsb() : connectBluetooth());
