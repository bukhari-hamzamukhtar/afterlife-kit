import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { play } from "@afterlife/kit";
import type { LngLat } from "./tiles";

/* Time, daylight and weather for the trip area. Weather comes from Open-Meteo (free, no key) and the
   last forecast is cached per trip, so with no signal it still shows "as of 2 h ago". */

interface Forecast {
  at: number;
  temp: number;
  feels: number;
  wind: number;
  gust: number;
  code: number;
  precip: number;
  sunrise: number;
  sunset: number;
  hourly: { t: number; temp: number; rain: number }[];
}

const WMO: Record<number, [string, string]> = {
  0: ["Clear", "☀"], 1: ["Mostly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁"],
  45: ["Fog", "🌫"], 48: ["Freezing fog", "🌫"], 51: ["Drizzle", "🌦"], 53: ["Drizzle", "🌦"], 55: ["Heavy drizzle", "🌧"],
  61: ["Light rain", "🌦"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"], 71: ["Light snow", "🌨"], 73: ["Snow", "🌨"], 75: ["Heavy snow", "❄"],
  80: ["Showers", "🌦"], 81: ["Showers", "🌧"], 82: ["Violent showers", "⛈"], 95: ["Thunderstorm", "⛈"], 96: ["Thunderstorm, hail", "⛈"], 99: ["Thunderstorm, hail", "⛈"],
};
const describe = (c: number) => WMO[c] ?? ["Weather", "🌡"];

async function fetchForecast([lng, lat]: LngLat): Promise<Forecast> {
  const u = new URL("https://api.open-meteo.com/v1/forecast");
  u.search = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,precipitation",
    hourly: "temperature_2m,precipitation_probability",
    daily: "sunrise,sunset",
    timezone: "auto",
    forecast_hours: "8",
    timeformat: "unixtime",
  }).toString();
  const r = await fetch(u);
  if (!r.ok) throw new Error("weather");
  const d = (await r.json()) as {
    current: { temperature_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number; wind_gusts_10m: number; precipitation: number };
    hourly: { time: number[]; temperature_2m: number[]; precipitation_probability: number[] };
    daily: { sunrise: number[]; sunset: number[] };
  };
  return {
    at: Date.now(),
    temp: d.current.temperature_2m,
    feels: d.current.apparent_temperature,
    wind: d.current.wind_speed_10m,
    gust: d.current.wind_gusts_10m,
    code: d.current.weather_code,
    precip: d.current.precipitation,
    sunrise: d.daily.sunrise[0]! * 1000,
    sunset: d.daily.sunset[0]! * 1000,
    hourly: d.hourly.time.map((t, i) => ({ t: t * 1000, temp: d.hourly.temperature_2m[i]!, rain: d.hourly.precipitation_probability[i] ?? 0 })),
  };
}

export function useConditions(space: string, center: LngLat | null) {
  const key = `trail:wx:${space}`;
  const [fc, setFc] = useState<Forecast | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") as Forecast | null;
    } catch {
      return null;
    }
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!center) return;
    let alive = true;
    const load = () =>
      fetchForecast(center)
        .then((f) => {
          if (!alive) return;
          setFc(f);
          localStorage.setItem(key, JSON.stringify(f));
        })
        .catch(() => {});
    if (!fc || Date.now() - fc.at > 20 * 60_000) void load();
    const t = setInterval(load, 20 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center?.[0], center?.[1]]);
  return { fc, now };
}

const hm = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

/** Live clock + daylight left (with a moon/sun arc). */
export function TimePanel({ fc, now }: { fc: Forecast | null; now: number }) {
  const t = new Date(now);
  const sunset = fc?.sunset ?? 0;
  const sunrise = fc?.sunrise ?? 0;
  const day = sunset > sunrise ? Math.min(1, Math.max(0, (now - sunrise) / (sunset - sunrise))) : 0.5;
  const dark = !!fc && (now > sunset || now < sunrise);
  const urgent = !!fc && !dark && sunset - now < 90 * 60_000;
  return (
    <motion.div className={`cond-card ${urgent ? "urgent" : ""}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onClick={() => play("tick")}>
      <div className="cond-label">Local time</div>
      <div className="cond-clock">
        {t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
        <motion.span key={t.getSeconds()} initial={{ opacity: 0.2 }} animate={{ opacity: 1 }}>
          :{String(t.getSeconds()).padStart(2, "0")}
        </motion.span>
      </div>
      <svg viewBox="0 0 120 60" className="cond-arc" aria-hidden>
        <path d="M8 56 A52 52 0 0 1 112 56" fill="none" stroke="var(--line)" strokeWidth="3" strokeDasharray="3 5" />
        <circle cx={60 - 52 * Math.cos(Math.PI * day)} cy={56 - 52 * Math.sin(Math.PI * day)} r="7" fill={dark ? "#e8f2ff" : "#ffcf4a"} style={{ filter: `drop-shadow(0 0 6px ${dark ? "#9fd8ff" : "#ffb547"})` }} />
      </svg>
      <div className="cond-sub">
        {!fc ? "Daylight: waiting for a forecast" : dark ? `Dark until ${new Date(sunrise + (now > sunset ? 86400000 : 0)).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : `${hm(sunset - now)} of daylight left`}
      </div>
      {urgent && <div className="cond-warn">Sunset soon. Head for camp.</div>}
    </motion.div>
  );
}

export function WeatherPanel({ fc, now }: { fc: Forecast | null; now: number }) {
  if (!fc)
    return (
      <div className="cond-card">
        <div className="cond-label">Weather</div>
        <div className="cond-sub">Loads with the first signal, then stays on this phone.</div>
      </div>
    );
  const [label, icon] = describe(fc.code);
  const stale = now - fc.at > 30 * 60_000;
  const maxRain = Math.max(...fc.hourly.map((h) => h.rain));
  return (
    <motion.div className="cond-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="cond-label">Weather at the trail</div>
      <div className="cond-wx">
        <motion.span className="cond-icon" animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity }}>
          {icon}
        </motion.span>
        <div>
          <div className="cond-temp">{Math.round(fc.temp)}°</div>
          <div className="cond-sub">
            {label} · feels {Math.round(fc.feels)}°
          </div>
        </div>
      </div>
      <div className="cond-row">
        <span>💨 {Math.round(fc.wind)} km/h</span>
        <span>gusts {Math.round(fc.gust)}</span>
      </div>
      <div className="cond-hours" aria-label="Next hours">
        {fc.hourly.slice(0, 6).map((h) => (
          <div key={h.t}>
            <motion.i style={{ height: `${Math.max(6, h.rain)}%` }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} />
            <span>{new Date(h.t).toLocaleTimeString(undefined, { hour: "numeric" })}</span>
          </div>
        ))}
      </div>
      <div className="cond-sub">
        {maxRain >= 50 ? `☔ ${maxRain}% chance of rain in the next hours` : "No heavy rain expected soon"}
        {stale ? ` · as of ${hm(now - fc.at)} ago` : ""}
      </div>
    </motion.div>
  );
}
