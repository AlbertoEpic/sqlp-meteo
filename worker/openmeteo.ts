import type { PuntoConfig } from "./zonas";
import type { DiaResumen, NivelAltitud, PuntoDetalle } from "./types";
import { cielo, peor } from "./cielo";

/**
 * Previsión desde Open-Meteo (modelos meteorológicos nacionales). Una sola petición por punto
 * con una "ubicación" por altitud (parámetro elevation). Datos CC BY 4.0: la atribución es obligatoria.
 * La API gratuita es para uso no comercial: revisar condiciones si la web tiene fines comerciales.
 */

const PASO = 3; // horas por columna
const HORARIAS = [
  "temperature_2m", "precipitation", "snowfall", "weather_code",
  "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high",
  "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "freezing_level_height",
].join(",");

export type Horario = { time: string[] } & Record<string, (number | null)[] | string[]>;

export async function cargarPunto(p: PuntoConfig, ahora = new Date()): Promise<PuntoDetalle> {
  const q = new URLSearchParams({
    latitude: p.altitudes.map(() => p.lat).join(","),
    longitude: p.altitudes.map(() => p.lon).join(","),
    elevation: p.altitudes.join(","),
    hourly: HORARIAS,
    timezone: "Europe/Madrid",
    forecast_days: "7",
    wind_speed_unit: "kmh",
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!r.ok) throw new Error(`Open-Meteo ${p.id}: HTTP ${r.status}`);
  const j = (await r.json()) as { hourly: Horario } | { hourly: Horario }[];
  const res = Array.isArray(j) ? j : [j];
  if (res.length !== p.altitudes.length) throw new Error(`Open-Meteo ${p.id}: respuesta inesperada (${res.length} ubicaciones)`);
  return construirPunto(p, res.map((x) => x.hourly), ahora);
}

/* ---------- Agregación a intervalos de 3 h (función pura, probada en test/smoke.ts) ---------- */

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r1 = (v: number) => Math.round(v * 10) / 10;
const serie = (h: Horario, k: string) => (h[k] ?? []) as (number | null)[];

function ventana<T>(a: T[], i: number): T[] {
  return a.slice(i, i + PASO);
}
const suma = (a: (number | null)[], i: number) => r1(ventana(a, i).reduce<number>((s, v) => s + (num(v) ?? 0), 0));
const maximo = (a: (number | null)[], i: number): number | null => {
  const v = ventana(a, i).map(num).filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
};

export function construirPunto(p: PuntoConfig, horarios: Horario[], ahora = new Date()): PuntoDetalle {
  const base = horarios[0];
  const idx = base.time.map((_, i) => i).filter((i) => Number(base.time[i].slice(11, 13)) % PASO === 0);
  const horas = idx.map((i) => base.time[i]);

  const niveles: NivelAltitud[] = p.altitudes.map((altitud, k) => {
    const h = horarios[k];
    const precip = idx.map((i) => suma(serie(h, "precipitation"), i));
    const nieve = idx.map((i) => suma(serie(h, "snowfall"), i));
    return {
      altitud,
      temp: idx.map((i) => num(serie(h, "temperature_2m")[i])),
      precip,
      nieve,
      // Open-Meteo: 7,5 cm de nieve ≈ 10 mm de agua (según su documentación; verificar)
      lluvia: precip.map((v, j) => r1(Math.max(0, v - nieve[j] / 7.5))),
      viento: {
        vel: idx.map((i) => num(serie(h, "wind_speed_10m")[i])),
        dir: idx.map((i) => num(serie(h, "wind_direction_10m")[i])),
        racha: idx.map((i) => maximo(serie(h, "wind_gusts_10m"), i)),
      },
      cielo: idx.map((i) => peor(ventana(serie(h, "weather_code"), i).map(num).filter((x): x is number => x !== null)) ?? 0),
    };
  });

  const inst = (k: string) => idx.map((i) => num(serie(base, k)[i]));
  const isocero = inst("freezing_level_height").map((v) => (v === null ? null : Math.round(v)));
  const nubes = { baja: inst("cloud_cover_low"), media: inst("cloud_cover_mid"), alta: inst("cloud_cover_high") };

  const ref = Math.max(0, p.altitudes.indexOf(p.altitudRef));
  const nv = niveles[ref];
  const porDia = new Map<string, number[]>();
  horas.forEach((t, j) => porDia.set(t.slice(0, 10), [...(porDia.get(t.slice(0, 10)) ?? []), j]));

  const dias: DiaResumen[] = [...porDia.entries()].map(([fecha, js]) => {
    const temps = js.map((j) => nv.temp[j]).filter((x): x is number => x !== null);
    const diurnos = js.filter((j) => { const hh = Number(horas[j].slice(11, 13)); return hh >= 6 && hh <= 18; });
    const codigo = peor(diurnos.map((j) => nv.cielo[j]));
    const fl = js.map((j) => isocero[j]).filter((x): x is number => x !== null);
    const rachas = js.map((j) => nv.viento.racha[j] ?? nv.viento.vel[j]).filter((x): x is number => x !== null);
    return {
      fecha,
      tMax: temps.length ? Math.round(Math.max(...temps)) : null,
      tMin: temps.length ? Math.round(Math.min(...temps)) : null,
      cielo: codigo === null ? null : cielo(codigo),
      probPrecipitacion: null,
      cotaNieve: null,
      isocero: fl.length ? { metros: Math.round(fl.reduce((a, b) => a + b, 0) / fl.length / 50) * 50, fuente: "open-meteo" } : null,
      precipitacion: r1(js.reduce((s, j) => s + nv.precip[j], 0)),
      nieve: r1(js.reduce((s, j) => s + nv.nieve[j], 0)),
      vientoMax: rachas.length ? Math.round(Math.max(...rachas)) : null,
    };
  });

  return {
    id: p.id, nombre: p.nombre, lat: p.lat, lon: p.lon,
    altitudBase: p.altitudBase, altitudRef: p.altitudRef,
    actualizado: ahora.toISOString(), intervaloHoras: PASO,
    horas, isocero, nubes, niveles, dias,
  };
}
