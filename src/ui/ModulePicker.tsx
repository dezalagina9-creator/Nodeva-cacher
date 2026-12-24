import { OPTIONAL_MODULES } from '../core';
import { useLang } from './i18n';
/** اختيار المديولات: كل مديول اختياري، والمالك يشغّل بس اللي محتاجه */
export default function ModulePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const l = useLang(); const tog = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (<div className="mods">{OPTIONAL_MODULES.map((m) => (<label key={m.key} className={`mod${value.includes(m.key) ? ' on' : ''}`}><input type="checkbox" checked={value.includes(m.key)} onChange={() => tog(m.key)} /><span><b>{l === 'ar' ? m.ar : m.en}</b><small>{l === 'ar' ? m.descAr : m.descEn}</small></span></label>))}</div>);
}
