import type { PuntoConfig } from "./zonas";
import type { DiaHorario, PuntoHorario, SerieHoraria } from "./types";
import { ahoraLocal, num, r1, serie, type Diario, type Horario } from "./openmeteo";

/** Series horarias de los 7 días previstos (todas las altitudes). Se guarda en KV y se sirve por días. */
export function construirHorario(p: PuntoConfig, horarios: Horario[], ahora = new Date(), diario?: Diario): PuntoHorario {
  const base = horarios[0];
  const { fecha: hoy } = ahoraLocal(ahora);
  const idx = base.time.map((_, i) => i).filter((i) => base.time[i].slice(0, 10) >= hoy);

  const series: SerieHoraria[] = p.altitudes.map((altitud, k) => {
    const h = horarios[k];
    const col = (n: string) => idx.map((i) => num(serie(h, n)[i]));
    const precip = idx.map((i) => r1(num(serie(h, "precipitation")[i]) ?? 0));
    const nieve = idx.map((i) => r1(num(serie(h, "snowfall")[i]) ?? 0));
    return {
      altitud,
      temp: col("temperature_2m"), sensacion: col("apparent_temperature"), humedad: col("relative_humidity_2m"),
      precip, nieve,
      lluvia: precip.map((v, j) => r1(Math.max(0, v - nieve[j] / 7.5))), // 7,5 cm de nieve ≈ 10 mm de agua
      vel: col("wind_speed_10m"), dir: col("wind_direction_10m"), racha: col("wind_gusts_10m"),
      cielo: idx.map((i) => num(serie(h, "weather_code")[i]) ?? 0),
      espesor: idx.map((i) => { const v = num(serie(h, "snow_depth")[i]); return v === null ? null : r1(v * 100); }),
    };
  });

  const b = (n: string) => idx.map((i) => num(serie(base, n)[i]));
  return {
    id: p.id, nombre: p.nombre, actualizado: ahora.toISOString(),
    horas: idx.map((i) => base.time[i]),
    isocero: b("freezing_level_height").map((v) => (v === null ? null : Math.round(v))),
    nubes: { baja: b("cloud_cover_low"), media: b("cloud_cover_mid"), alta: b("cloud_cover_high") },
    soleado: b("sunshine_duration").map((v) => (v === null ? null : Math.round(v / 60))),
    sol: (diario?.time ?? []).map((fecha, i) => ({ fecha, sale: (diario?.sunrise[i] ?? "").slice(11, 16), pone: (diario?.sunset[i] ?? "").slice(11, 16) })).filter((x) => x.fecha >= hoy),
    series,
  };
}

/** Recorta un día (24 horas) a una altitud. null si el día o la altitud no existen. */
export function cortarDia(ph: PuntoHorario, fecha: string, altitud: number): DiaHorario | null {
  const s = ph.series.find((x) => x.altitud === altitud);
  const idx = ph.horas.map((_, i) => i).filter((i) => ph.horas[i].startsWith(fecha));
  if (!s || !idx.length) return null;
  const c = <T>(a: T[]): T[] => idx.map((i) => a[i]);
  const so = ph.sol.find((x) => x.fecha === fecha);
  return {
    punto: ph.id, nombre: ph.nombre, fecha, altitud, actualizado: ph.actualizado,
    sol: so ? { sale: so.sale, pone: so.pone } : null,
    horas: c(ph.horas), isocero: c(ph.isocero),
    nubes: { baja: c(ph.nubes.baja), media: c(ph.nubes.media), alta: c(ph.nubes.alta) },
    soleado: c(ph.soleado),
    serie: {
      temp: c(s.temp), sensacion: c(s.sensacion), humedad: c(s.humedad), precip: c(s.precip), nieve: c(s.nieve), lluvia: c(s.lluvia),
      vel: c(s.vel), dir: c(s.dir), racha: c(s.racha), cielo: c(s.cielo), espesor: c(s.espesor),
    },
  };
}
