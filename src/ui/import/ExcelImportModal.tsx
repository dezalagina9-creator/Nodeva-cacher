import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { validateImport, validRows, templateRows, textColumns, type ImportSchema, type ImportResult, type Cell, type Value } from '../../core';
import { useLang } from '../i18n';
export interface ImportOutcome { inserted: number; error?: string; note?: string }
export interface Props {
  schema: ImportSchema; open: boolean; onClose: () => void;
  /** بيستلم كل الصفوف الصحيحة مرة واحدة (حفظ جماعي) */
  onImport: (rows: Record<string, Value>[]) => Promise<ImportOutcome>;
  /** قيم موجودة بالفعل (للحقول unique) عشان نمنع التكرار قبل الحفظ */
  loadExisting?: () => Promise<Record<string, Set<string>>>;
}
/** تحميل نموذج إكسل: العناوين + صف مثال، وأعمدة الباركود/التليفون كنص عشان إكسل ما يحوّلهاش لصيغة علمية */
export const downloadTemplate = (schema: ImportSchema) => {
  const aoa = templateRows(schema); const ws = XLSX.utils.aoa_to_sheet(aoa); const rowsN = 500;
  for (const c of textColumns(schema)) for (let r = 1; r <= rowsN; r++) { const ref = XLSX.utils.encode_cell({ r, c }); const cell: XLSX.CellObject = ws[ref] || (ws[ref] = { t: 's', v: '' }); cell.t = 's'; cell.v = String(cell.v ?? ''); cell.z = '@'; }
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rowsN, c: schema.fields.length - 1 } });
  ws['!cols'] = schema.fields.map((f) => ({ wch: Math.max(14, f.header.length + 4) }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'نموذج'); XLSX.writeFile(wb, `${schema.id}-template.xlsx`);
};
export const readSheet = async (file: File): Promise<Cell[][]> => {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true, codepage: 65001 }); const ws = wb.Sheets[wb.SheetNames[0]]; if (!ws) return [];
  return XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: '' });
};
const T = {
  ar: { btn: 'استيراد من إكسل', title: 'استيراد', tpl: 'تحميل نموذج الإكسل', pick: 'اختار ملف إكسل أو CSV', hint: 'بيتم التعرّف على الأعمدة بالاسم، يعني الترتيب مش مهم والأعمدة الزيادة بتتجاهل.', total: 'إجمالي الصفوف', valid: 'صفوف سليمة', invalid: 'صفوف فيها أخطاء', missing: 'أعمدة ناقصة في الملف', ignored: 'أعمدة اتجاهلت', line: 'سطر', errors: 'الأخطاء', all: 'الكل', bad: 'الأخطاء بس', go: 'استيراد الصفوف السليمة فقط', cancel: 'إغلاق', saving: 'جاري الحفظ…', done: 'تم الاستيراد', rows: 'صف', read: 'تعذّر قراءة الملف', again: 'اختيار ملف تاني', noRows: 'الملف مفيهوش صفوف بيانات', shown: 'معروض أول 200 صف' },
  en: { btn: 'Import from Excel', title: 'Import', tpl: 'Download Excel template', pick: 'Choose an Excel or CSV file', hint: 'Columns are matched by header name, so order does not matter and extra columns are ignored.', total: 'Total rows', valid: 'Valid rows', invalid: 'Rows with errors', missing: 'Missing columns', ignored: 'Ignored columns', line: 'Row', errors: 'Errors', all: 'All', bad: 'Errors only', go: 'Import valid rows only', cancel: 'Close', saving: 'Saving…', done: 'Import finished', rows: 'rows', read: 'Could not read the file', again: 'Choose another file', noRows: 'The file has no data rows', shown: 'Showing first 200 rows' },
};
export const importLabel = (l: 'ar' | 'en') => T[l].btn;
export default function ExcelImportModal({ schema, open, onClose, onImport, loadExisting }: Props) {
  const l = useLang(); const t = T[l]; const [res, setRes] = useState<ImportResult | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [out, setOut] = useState<ImportOutcome | null>(null); const [only, setOnly] = useState(false); const fileRef = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => (res ? res.rows.filter((r) => !only || r.errors.length).slice(0, 200) : []), [res, only]);
  if (!open) return null;
  const reset = () => { setRes(null); setOut(null); setMsg(''); if (fileRef.current) fileRef.current.value = ''; };
  const close = () => { reset(); onClose(); };
  const onFile = async (f: File | undefined) => {
    if (!f) return; setMsg(''); setOut(null); setBusy(true);
    try { const data = await readSheet(f); const ex = loadExisting ? await loadExisting() : {}; const r = validateImport(data, schema, ex); setRes(r); if (!r.total && !r.missingColumns.length) setMsg(t.noRows); }
    catch { setMsg(t.read); } finally { setBusy(false); }
  };
  const go = async () => { if (!res) return; setBusy(true); setMsg(''); try { setOut(await onImport(validRows(res))); } catch (e: any) { setOut({ inserted: 0, error: e?.message || String(e) }); } finally { setBusy(false); } };
  const title = l === 'ar' ? schema.title : schema.titleEn;
  return (<div className="modal-bg" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && close()}><div className="modal" dir={l === 'ar' ? 'rtl' : 'ltr'}>
    <div className="row"><h3>{t.title}: {title}</h3><span className="sp" /><button onClick={close}>{t.cancel}</button></div>
    {!out && <><div className="row"><button onClick={() => downloadTemplate(schema)}>⬇ {t.tpl}</button><label className="filebtn">{res ? t.again : t.pick}<input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label></div><small>{t.hint}</small></>}
    {msg && <div className="msg">{msg}</div>}{busy && <p>{t.saving.replace('الحفظ', '').replace('Saving', 'Working')}</p>}
    {res && res.missingColumns.length > 0 && <div className="msg"><b>{t.missing}:</b> {res.missingColumns.join('، ')}</div>}
    {res && !res.missingColumns.length && !out && <>
      <div className="row"><span className="chip">{t.total}: {res.total}</span><span className="chip ready">{t.valid}: {res.valid}</span><span className="chip cancelled">{t.invalid}: {res.invalid}</span>{res.ignoredColumns.length > 0 && <small>{t.ignored}: {res.ignoredColumns.join('، ')}</small>}</div>
      <div className="row"><button className={!only ? 'on' : ''} onClick={() => setOnly(false)}>{t.all}</button><button className={only ? 'on' : ''} onClick={() => setOnly(true)}>{t.bad}</button></div>
      <div style={{ overflow: 'auto', maxHeight: '45vh' }}><table><thead><tr><th>{t.line}</th>{schema.fields.map((f) => <th key={f.key}>{f.header}{f.required ? ' *' : ''}</th>)}<th>{t.errors}</th></tr></thead>
        <tbody>{shown.map((r) => <tr key={r.line} className={r.errors.length ? 'bad' : ''}><td>{r.line}</td>{schema.fields.map((f) => <td key={f.key}>{String(r.values[f.key] ?? '')}</td>)}<td>{r.errors.join(' · ')}</td></tr>)}</tbody></table></div>
      {res.rows.length > 200 && <small>{t.shown}</small>}
      <button className="pay" disabled={busy || res.valid === 0} onClick={go}>{busy ? t.saving : `${t.go} (${res.valid})`}</button></>}
    {out && <div className={out.error ? 'msg' : 'card'}><b>{out.error ? out.error : `${t.done}: ${out.inserted} ${t.rows}`}</b>{out.note && <div>{out.note}</div>}<div className="row"><button onClick={reset}>{t.again}</button><button className="pay" onClick={close}>{t.cancel}</button></div></div>}
  </div></div>);
}
/** زر جاهز: حطه في شريط أي صفحة */
export function ImportButton({ schema, onImport, loadExisting }: Omit<Props, 'open' | 'onClose'>) {
  const l = useLang(); const [open, setOpen] = useState(false);
  return (<><button onClick={() => setOpen(true)}>⬆ {T[l].btn}</button><ExcelImportModal schema={schema} open={open} onClose={() => setOpen(false)} onImport={onImport} loadExisting={loadExisting} /></>);
}
