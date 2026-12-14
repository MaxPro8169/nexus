// Wetter von Open-Meteo (kostenlos, ohne Schlüssel, ohne Anmeldung)
import { useEffect, useState } from 'react';
import { useData } from '../lib/data';
import { Card, Empty, Icon } from '../components/ui';
import { WD, pD } from '../lib/util';

interface Wx { t: number; code: number; wind: number; hourly: { h: string; t: number; p: number }[]; days: { d: string; max: number; min: number; code: number; p: number }[] }
const DESC: [number[], string, string][] = [
  [[0], 'klar', 'sun'], [[1, 2], 'leicht bewölkt', 'cloud'], [[3], 'bedeckt', 'cloud'], [[45, 48], 'Nebel', 'cloud'],
  [[51, 53, 55, 56, 57], 'Niesel', 'rain'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Regen', 'rain'], [[71, 73, 75, 77, 85, 86], 'Schnee', 'rain'], [[95, 96, 99], 'Gewitter', 'bolt'],
];
export const wxDesc = (c: number) => DESC.find(x => x[0].includes(c)) || [[], '', 'cloud'] as const;
export const wxText = (w: Wx) => Math.round(w.t) + '° ' + wxDesc(w.code)[1];

let cache: { at: number; key: string; wx: Wx } | null = null;
export function useWeather() {
  const p = useData().settings.profile;
  const lat = p?.lat ?? 52.52, lon = p?.lon ?? 13.4, key = lat + ',' + lon;
  const [wx, setWx] = useState<Wx | null>(cache && cache.key === key ? cache.wx : null);
  useEffect(() => {
    if (cache && cache.key === key && Date.now() - cache.at < 20 * 60_000) { setWx(cache.wx); return; }
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FBerlin&forecast_days=5`;
    fetch(u).then(r => r.json()).then(j => {
      const nowH = new Date().getHours();
      const w: Wx = {
        t: j.current.temperature_2m, code: j.current.weather_code, wind: j.current.wind_speed_10m,
        hourly: (j.hourly.time as string[]).map((h, i) => ({ h, t: j.hourly.temperature_2m[i], p: j.hourly.precipitation_probability[i] })).slice(nowH, nowH + 12),
        days: (j.daily.time as string[]).map((d, i) => ({ d, max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i], code: j.daily.weather_code[i], p: j.daily.precipitation_probability_max[i] })),
      };
      cache = { at: Date.now(), key, wx: w }; setWx(w);
    }).catch(() => { /* offline */ });
  }, [key, lat, lon]);
  return wx;
}

export function WeatherCard({ wx, className }: { wx: Wx | null; className?: string }) {
  const ort = useData().settings.profile?.ort;
  return <Card title="Wetter" extra={ort} className={className}>
    {!wx ? <Empty>Wetter wird geladen …</Empty> : <>
      <div className="row nowrap"><Icon n={wxDesc(wx.code)[2]} s={34} /><b className="big">{Math.round(wx.t)}°</b><span className="mut">{wxDesc(wx.code)[1]} · Wind {Math.round(wx.wind)} km/h</span></div>
      <div className="wx-h">{wx.hourly.filter((_, i) => i % 2 === 0).map(h => <div key={h.h}><small>{h.h.slice(11, 13)} Uhr</small><b>{Math.round(h.t)}°</b><small className={h.p >= 50 ? 'blue' : 'dim'}>{h.p}%</small></div>)}</div>
      <div className="wx-d">{wx.days.slice(1, 5).map(d => <div key={d.d}><small>{WD[pD(d.d).getDay()].slice(0, 2)}</small><Icon n={wxDesc(d.code)[2]} s={18} /><b>{Math.round(d.max)}°</b><small className="dim">{Math.round(d.min)}°</small></div>)}</div>
    </>}
  </Card>;
}
