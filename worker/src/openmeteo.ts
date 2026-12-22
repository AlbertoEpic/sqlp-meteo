import type { PuntoConfig } from "./zonas";
import type { DiaResumen, NivelAltitud, PuntoDetalle } from "./types";
import { cielo, peor } from "./cielo";

/**
 * Previsión desde Open-Meteo (modelos meteorológicos nacionales). Una sola petición por punto
 * con una "ubicación" por altitud (parámetro elevation). Datos CC BY 4.0: la atribución es obligatoria.
 * La API gratuita es para uso no comercial: revisar condiciones si la web tiene fines comerciales.
 * Se piden también 7 días pasados (past_days) para el histórico reciente de nieve.
 */

const PASO = 3; // horas por columna
const DIAS_PASADOS = 7;
const HORARIAS = [
  "temperature_2m", "apparent_temperature", "relative_humidity_2m",
  "precipitation", "snowfall", "snow_depth", "weather_code",
  "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high",
  "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "freezing_level_height", "sunshine_duration",
].join(",");

export type Horario = { time: string[] } & Record<string, (number | null)[] | string[]>;
export interface Diario { time: string[]; sunrise: string[]; sunset: string[] }
interface Respuesta { hourly: Horario; daily?: Diario }

export async function cargarOpenMeteo(p: PuntoConfig): Promise<{ horarios: Horario[]; diario?: Diario }> {
  const q = new URLSearchParams({
    latitude: p.altitudes.map(() => p.lat).join(","),
    longitude: p.altitudes.map(() => p.lon).join(","),
    elevation: p.altitudes.join(","),
    hourly: HORARIAS,
    daily: "sunrise,sunset",
    timezone: "Europe/Madrid",
    past_days: String(DIAS_PASADOS),
    forecast_days: "7",
    wind_speed_unit: "kmh",
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!r.ok) throw new Error(`Open-Meteo ${p.id}: HTTP ${r.status}`);
  const j = (await r.json()) as Respuesta | Respuesta[];
  const res = Array.isArray(j) ? j : [j];
  if (res.length !== p.altitudes.length) throw new Error(`Open-Meteo ${p.id}: respuesta inesperada (${res.length} ubicaciones)`);
  return { horarios: res.map((x) => x.hourly), diario: res[0].daily };
}

/** Atajo: una petición y el detalle de 3 h. */
export async function cargarPunto(p: PuntoConfig, ahora = new Date()): Promise<PuntoDetalle> {
  const { horarios, diario } = await cargarOpenMeteo(p);
  return construirPunto(p, horarios, ahora, diario);
}

/* ---------- Agregación a intervalos de 3 h (función pura, probada en test/smoke.ts) ---------- */

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const r1 = (v: number) => Math.round(v * 10) / 10;
export const serie = (h: Horario, k: string) => (h[k] ?? []) as (number | null)[];
const ventana = <T>(a: T[], i: number): T[] => a.slice(i, i + PASO);
const suma = (a: (number | null)[], i: number) => r1(ventana(a, i).reduce<number>((s, v) => s + (num(v) ?? 0), 0));
const maximo = (a: (number | null)[], i: number): number | null => {
  const v = ventana(a, i).map(num).filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
};

const FMT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Fecha local de hoy e inicio (hora local) del intervalo de 3 h en curso. */
export function ahoraLocal(d: Date): { fecha: string; slot: string } {
  const s = FMT.format(d).replace(/\s+/, "T");
  const h = Number(s.slice(11, 13));
  return { fecha: s.slice(0, 10), slot: `${s.slice(0, 11)}${String(h - (h % PASO)).padStart(2, "0")}:00` };
}

export function construirPunto(p: PuntoConfig, horarios: Horario[], ahora = new Date(), diario?: Diario): PuntoDetalle {
  const base = horarios[0];
  const { fecha: hoy, slot } = ahoraLocal(ahora);
  const todos = base.time.map((_, i) => i).filter((i) => Number(base.time[i].slice(11, 13)) % PASO === 0);
  const fut = todos.filter((i) => base.time[i].slice(0, 10) >= hoy); // desde hoy 00:00
  const pas = todos.filter((i) => base.time[i] < slot).slice(-((DIAS_PASADOS * 24) / PASO)); // hasta el intervalo actual
  const horas = fut.map((i) => base.time[i]);

  const niveles: NivelAltitud[] = p.altitudes.map((altitud, k) => {
    const h = horarios[k];
    const nieveH = serie(h, "snowfall");
    const espesorCm = (i: number) => { const v = num(serie(h, "snow_depth")[i]); return v === null ? null : r1(v * 100); };
    const precip = fut.map((i) => suma(serie(h, "precipitation"), i));
    const nieve = fut.map((i) => suma(nieveH, i));
    return {
      altitud,
      temp: fut.map((i) => num(serie(h, "temperature_2m")[i])),
      precip,
      nieve,
      // Open-Meteo: 7,5 cm de nieve ≈ 10 mm de agua (según su documentación; verificar)
      lluvia: precip.map((v, j) => r1(Math.max(0, v - nieve[j] / 7.5))),
      viento: {
        vel: fut.map((i) => num(serie(h, "wind_speed_10m")[i])),
        dir: fut.map((i) => num(serie(h, "wind_direction_10m")[i])),
        racha: fut.map((i) => maximo(serie(h, "wind_gusts_10m"), i)),
      },
      cielo: fut.map((i) => peor(ventana(serie(h, "weather_code"), i).map(num).filter((x): x is number => x !== null)) ?? 0),
      sensacion: fut.map((i) => num(serie(h, "apparent_temperature")[i])),
      humedad: fut.map((i) => num(serie(h, "relative_humidity_2m")[i])),
      espesor: fut.map(espesorCm),
      pasado: { horas: pas.map((i) => base.time[i]), nieve: pas.map((i) => suma(nieveH, i)), espesor: pas.map(espesorCm) },
    };
  });

  const inst = (k: string) => fut.map((i) => num(serie(base, k)[i]));
  const sunS = serie(base, "sunshine_duration");
  const sol3 = fut.map((i) => ventana(sunS, i).reduce<number>((s, v) => s + (num(v) ?? 0), 0)); // segundos de sol por intervalo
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
      horasSol: sunS.length ? r1(js.reduce((s, j) => s + sol3[j], 0) / 3600) : null,
    };
  });

  const sol = (diario?.time ?? []).map((fecha, i) => ({ fecha, sale: (diario?.sunrise[i] ?? "").slice(11, 16), pone: (diario?.sunset[i] ?? "").slice(11, 16) })).filter((x) => x.fecha >= hoy);

  return {
    id: p.id, nombre: p.nombre, lat: p.lat, lon: p.lon,
    altitudBase: p.altitudBase, altitudRef: p.altitudRef,
    actualizado: ahora.toISOString(), intervaloHoras: PASO,
    horas, isocero, nubes, niveles, sol, dias,
  };
}
