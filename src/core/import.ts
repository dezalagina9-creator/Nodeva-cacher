/** استيراد إكسل/CSV: منطق نقي (بدون مكتبات) — المطابقة بأسماء الأعمدة والتحقق قبل الحفظ */
export type FieldType = 'text' | 'number' | 'integer' | 'phone' | 'code' | 'date' | 'enum' | 'boolean';
export interface ImportField {
  key: string; header: string; aliases?: string[]; required?: boolean; type: FieldType; example: string | number;
  /** type=enum: القيم المسموحة (value) وأسماءها المقبولة */
  options?: { value: string; labels: string[] }[]; min?: number; unique?: boolean;
}
export interface ImportSchema { id: string; title: string; titleEn: string; fields: ImportField[] }
export type Cell = string | number | boolean | null | undefined;
export type Value = string | number | boolean | null;
export interface ParsedRow { line: number; values: Record<string, Value>; errors: string[] }
export interface ImportResult { rows: ParsedRow[]; total: number; valid: number; invalid: number; missingColumns: string[]; ignoredColumns: string[] }

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const westernDigits = (s: string): string => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
/** توحيد النص العربي للمقارنة: تشكيل/تطويل، أ إ آ ← ا، ة ← ه، ى ← ي، ئ ← ي، ؤ ← و، أرقام هندية، مسافات وعلامات */
export const normalizeText = (s: unknown): string =>
  westernDigits(String(s ?? '')).normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و')
    .replace(/[()\[\]{}*:؛؟?!.,،_\-/\\|"'`~]/g, ' ').replace(/\s+/g, ' ').trim();

export const fieldNames = (f: ImportField): string[] => [f.header, ...(f.aliases || []), f.key];
/** مطابقة صف العناوين بالحقول بالاسم (مش بالترتيب) */
export const mapHeaders = (headerRow: Cell[], schema: ImportSchema): { map: Record<string, number>; missing: ImportField[]; ignored: string[] } => {
  const norm = headerRow.map((h) => normalizeText(h)); const map: Record<string, number> = {}; const used = new Set<number>();
  for (const f of schema.fields) { const names = fieldNames(f).map(normalizeText); const i = norm.findIndex((h, idx) => h !== '' && !used.has(idx) && names.includes(h)); if (i >= 0) { map[f.key] = i; used.add(i); } }
  return { map, missing: schema.fields.filter((f) => f.required && !(f.key in map)), ignored: headerRow.map((h, i) => ({ h: String(h ?? '').trim(), i })).filter((x) => x.h && !used.has(x.i)).map((x) => x.h) };
};
const isEmpty = (c: Cell) => c === null || c === undefined || (typeof c === 'string' && c.trim() === '');
const SCI = /^[+-]?\d+(\.\d+)?e[+-]?\d+$/i;
/** رقم كبير جاي من إكسل كـ number → نص كامل من غير صيغة علمية */
const bigNumToString = (n: number): string => (Number.isInteger(n) ? BigInt(n).toString() : String(n));
export const parseNumber = (c: Cell): number | null => {
  if (typeof c === 'number') return Number.isFinite(c) ? c : null; if (typeof c !== 'string') return null;
  let s = westernDigits(c).replace(/[٬\s\u00A0]/g, '').replace(/٫/g, '.'); if (s === '') return null;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
export const excelSerialToIso = (n: number): string => new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
export const parseDate = (c: Cell): string | null => {
  if (typeof c === 'number') return c > 20000 && c < 80000 ? excelSerialToIso(c) : null; if (typeof c !== 'string') return null;
  const s = westernDigits(c.trim()); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s); let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s); if (!m) return null; d = +m[1]; mo = +m[2]; y = +m[3]; }
  const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
};
export const normPhoneCell = (c: Cell): string | null => {
  if (isEmpty(c)) return ''; const isNum = typeof c === 'number'; let s = isNum ? bigNumToString(c as number) : westernDigits(String(c)).trim(); if (SCI.test(s)) return null;
  s = s.replace(/[\s\-().]/g, ''); if (!/^\+?\d{6,15}$/.test(s)) return null;
  if (isNum && /^1\d{9}$/.test(s)) s = '0' + s;   // إكسل أكل الصفر في موبايل مصري
  return s;
};
const parseBool = (c: Cell): boolean | null => { if (typeof c === 'boolean') return c; if (typeof c === 'number') return c === 1 ? true : c === 0 ? false : null; const s = normalizeText(c); if (['نعم', 'ايوه', 'اه', 'yes', 'y', 'true', '1'].includes(s)) return true; if (['لا', 'no', 'n', 'false', '0'].includes(s)) return false; return null; };

const parseCell = (c: Cell, f: ImportField): { v?: Value; err?: string } => {
  if (isEmpty(c)) return { v: f.type === 'text' || f.type === 'code' || f.type === 'phone' || f.type === 'enum' || f.type === 'date' ? '' : null };
  switch (f.type) {
    case 'text': return { v: String(c).trim() };
    case 'code': { const s = typeof c === 'number' ? bigNumToString(c) : westernDigits(String(c)).trim(); if (SCI.test(s)) return { err: `«${f.header}» جه بصيغة علمية (${s}). صيّغ العمود كنص في الإكسل` }; return { v: s }; }
    case 'phone': { const p = normPhoneCell(c); return p === null ? { err: `«${f.header}» مش رقم تليفون صحيح` } : { v: p }; }
    case 'number': case 'integer': {
      const n = parseNumber(c); if (n === null) return { err: `«${f.header}» لازم يكون رقم` }; if (f.type === 'integer' && !Number.isInteger(n)) return { err: `«${f.header}» لازم يكون رقم صحيح` };
      if (f.min !== undefined && n < f.min) return { err: `«${f.header}» لازم يكون ${f.min} أو أكتر` }; return { v: n };
    }
    case 'date': { const d = parseDate(c); return d ? { v: d } : { err: `«${f.header}» تاريخ غير صحيح (اكتبه مثل 2026-12-31)` }; }
    case 'boolean': { const b = parseBool(c); return b === null ? { err: `«${f.header}» اكتب نعم أو لا` } : { v: b }; }
    case 'enum': { const s = normalizeText(c); const o = (f.options || []).find((x) => normalizeText(x.value) === s || x.labels.some((l) => normalizeText(l) === s)); return o ? { v: o.value } : { err: `«${f.header}» قيمة غير معروفة (المسموح: ${(f.options || []).map((x) => x.labels[0]).join('، ')})` }; }
  }
};
export const exampleRow = (schema: ImportSchema): (string | number)[] => schema.fields.map((f) => f.example);
export const templateRows = (schema: ImportSchema): (string | number)[][] => [schema.fields.map((f) => f.header), exampleRow(schema)];
export const textColumns = (schema: ImportSchema): number[] => schema.fields.map((f, i) => (f.type === 'code' || f.type === 'phone' || f.type === 'text' ? i : -1)).filter((i) => i >= 0);

/** rows = مصفوفة صفوف (الصف الأول عناوين). existing = قيم موجودة بالفعل في الداتابيز للحقول unique (مثلاً الباركود) */
export const validateImport = (data: Cell[][], schema: ImportSchema, existing: Record<string, Set<string>> = {}): ImportResult => {
  const empty: ImportResult = { rows: [], total: 0, valid: 0, invalid: 0, missingColumns: [], ignoredColumns: [] };
  let h = data.findIndex((r) => r.some((c) => !isEmpty(c))); if (h < 0) return empty;   // أول صف فيه بيانات = العناوين
  const { map, missing, ignored } = mapHeaders(data[h], schema);
  if (missing.length) return { ...empty, missingColumns: missing.map((f) => f.header), ignoredColumns: ignored };
  const exNorm = exampleRow(schema).map((x) => normalizeText(x)); const seen: Record<string, Map<string, number>> = {}; const rows: ParsedRow[] = [];
  for (let i = h + 1; i < data.length; i++) {
    const raw = data[i]; if (!raw || raw.every(isEmpty)) continue;
    const cells = schema.fields.map((f) => (f.key in map ? raw[map[f.key]] : undefined));
    if (cells.every((c, k) => normalizeText(c) === exNorm[k]) && i === h + 1) continue;   // صف المثال في النموذج
    const values: Record<string, Value> = {}; const errors: string[] = [];
    schema.fields.forEach((f, k) => {
      const r = parseCell(cells[k], f); if (r.err) errors.push(r.err); else values[f.key] = r.v ?? null;
      if (!r.err && f.required && (values[f.key] === '' || values[f.key] === null)) errors.push(`«${f.header}» مطلوب`);
      if (!r.err && f.unique && typeof values[f.key] === 'string' && values[f.key] !== '') {
        const key = normalizeText(values[f.key]); const m = (seen[f.key] ||= new Map());
        if (m.has(key)) errors.push(`«${f.header}» مكرر في الملف (سطر ${m.get(key)})`); else m.set(key, i + 1);
        if (existing[f.key]?.has(String(values[f.key]))) errors.push(`«${f.header}» موجود قبل كده في البرنامج`);
      }
    });
    rows.push({ line: i + 1, values, errors });
  }
  const invalid = rows.filter((r) => r.errors.length).length;
  return { rows, total: rows.length, valid: rows.length - invalid, invalid, missingColumns: [], ignoredColumns: ignored };
};
export const validRows = (r: ImportResult): Record<string, Value>[] => r.rows.filter((x) => !x.errors.length).map((x) => x.values);
export const chunk = <T,>(a: T[], n: number): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
