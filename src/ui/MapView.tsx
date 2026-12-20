import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
export interface Pin { id: string; lat: number; lng: number; label: string; color?: string }
const icon = (c: string) => L.divIcon({ className: '', html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${c};border:3px solid #fff;box-shadow:0 1px 6px #0006"></div>`, iconSize: [22, 22], iconAnchor: [11, 22] });
const CAIRO: [number, number] = [30.0444, 31.2357];
/** خريطة OpenStreetMap: pins للعرض، أو pick لاختيار موقع بالضغط/السحب */
export default function MapView({ pins = [], pick, onPick, height = 340 }: { pins?: Pin[]; pick?: { lat: number; lng: number } | null; onPick?: (p: { lat: number; lng: number }) => void; height?: number }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null); const pk = useRef<L.Marker | null>(null); const fitted = useRef(false);
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true }).setView(pick ? [pick.lat, pick.lng] : CAIRO, pick ? 16 : 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    layer.current = L.layerGroup().addTo(m); map.current = m;
    if (onPick) m.on('click', (e: L.LeafletMouseEvent) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }));
    setTimeout(() => m.invalidateSize(), 100);
    return () => { m.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const m = map.current; if (!m || !layer.current) return; layer.current.clearLayers();
    pins.forEach((p) => L.marker([p.lat, p.lng], { icon: icon(p.color || '#0f4c5c'), title: p.label }).bindTooltip(p.label, { permanent: false }).addTo(layer.current!));
    if (pins.length && !fitted.current) { fitted.current = true; m.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])).pad(0.3), { maxZoom: 16 }); }
  }, [pins]);
  useEffect(() => {
    const m = map.current; if (!m || !onPick) return;
    if (!pick) { pk.current?.remove(); pk.current = null; return; }
    if (!pk.current) { pk.current = L.marker([pick.lat, pick.lng], { icon: icon('#f2a33a'), draggable: true }).addTo(m); pk.current.on('dragend', () => { const p = pk.current!.getLatLng(); onPick({ lat: p.lat, lng: p.lng }); }); } else pk.current.setLatLng([pick.lat, pick.lng]);
    m.setView([pick.lat, pick.lng], Math.max(m.getZoom(), 16));
  }, [pick?.lat, pick?.lng]);
  return <div ref={el} className="map" style={{ height }} />;
}
