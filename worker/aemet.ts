import type { ZonaConfig } from "./zonas";
import type { Aludes, DiaPrevision, PuntoPrevision, ZonaPrevision } from "./types";
import { isoceroDiarioOpenMeteo } from "./openmeteo";

const BASE = "https://opendata.aemet.es/opendata/api";
export const ATRIBUCION = "Fuente: AEMET (Agencia Estatal de Meteorología)";

/** AEMET a veces sirve ISO-8859-15: decodificamos según el charset declarado. */
async function leerTexto(r: Response): Promise<string> {
  const ct = r.headers.get("content-type") ?? "";
  const charset = /charset=([^;]+)/i.exec(ct)?.[1]?.trim().toLowerCase() ?? "utf-8";
  const buf = await r.arrayBuffer();
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

/** OpenData responde en dos pasos: primero una URL temporal ("datos") y luego los datos. */
async function aemetDatos<T>(path: string, apiKey: string): Promise<T> {
  const r1 = await fetch(`${BASE}${path}`, { headers: { api_key: apiKey, accept: "application/json" } });
  if (!r1.ok) throw new Error(`AEMET ${path}: HTTP ${r1.status}`);
  const meta = JSON.parse(await leerTexto(r1)) as { estado?: number; descripcion?: string; datos?: string };
  if (meta.estado !== 200 || !meta.datos) {
    throw new Error(`AEMET ${path}: estado ${meta.estado} ${meta.descripcion ?? ""}`);
  }
  const r2 = await fetch(meta.datos);
  if (!r2.ok) throw new Error(`AEMET datos de ${path}: HTTP ${r2.status}`);
  return JSON.parse(await leerTexto(r2)) as T;
}

/* ---------- Predicción diaria por municipio ---------- */

interface Franja {
  value: string;
  periodo?: string;
  descripcion?: string;
}
interface DiaAemet {
  fecha: string;
  temperatura?: { maxima?: number; minima?: number };
  probPrecipitacion?: Franja[];
  estadoCielo?: Franja[];
  cotaNieve?: Franja[];
}
interface MunicipioResp {
  prediccion: { dia: DiaAemet[] };
}

const num = (v: unknown): number | null =>
  v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);

const numeros = (fr?: Franja[]): number[] =>
  (fr ?? []).map((f) => num(f.value)).filter((n): n is number => n !== null);

function diaDesdeAemet(d: DiaAemet): DiaPrevision {
  const probs = numeros(d.probPrecipitacion);
  const cotas = numeros(d.cotaNieve);
  const cielos = d.estadoCielo ?? [];
  const cielo = cielos.find((f) => f.periodo === "00-24" && f.value) ?? cielos.find((f) => f.value) ?? null;
  return {
    fecha: d.fecha.slice(0, 10),
    tMax: num(d.temperatura?.maxima),
    tMin: num(d.temperatura?.minima),
    cielo: cielo ? { codigo: cielo.value, descripcion: cielo.descripcion ?? "" } : null,
    probPrecipitacion: probs.length ? Math.max(...probs) : null,
    cotaNieve: cotas.length ? Math.max(...cotas) : null,
    isocero: null,
  };
}

/* ---------- Estado de la campaña de aludes (best effort) ---------- */

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/**
 * Lee la página pública de AEMET y deduce el estado de la campaña y la fecha
 * de elaboración. No interpreta niveles de peligro: solo informa y enlaza.
 * Si algo no cuadra devuelve "desconocido" (la UI debe limitarse a enlazar).
 */
export async function estadoAludes(paginaUrl: string, boletinUrl: string): Promise<Aludes> {
  const base: Aludes = { estado: "desconocido", elaborado: null, obsoleto: false, boletinUrl, fuente: "AEMET" };
  try {
    const r = await fetch(paginaUrl);
    if (!r.ok) return base;
    const texto = await leerTexto(r);

    const m = /Elaborado el d[ií]a\s+(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/i.exec(texto);
    let elaborado: string | null = null;
    if (m) {
      const mes = MESES.indexOf(m[2].toLowerCase());
      if (mes >= 0) {
        elaborado = `${m[3]}-${String(mes + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      }
    }
    const finalizada = /se da por finalizada la campa/i.test(texto);
    const horas = elaborado ? (Date.now() - Date.parse(elaborado)) / 3_600_000 : null;

    if (finalizada) return { ...base, estado: "finalizada", elaborado };
    if (elaborado) return { ...base, estado: "activa", elaborado, obsoleto: horas !== null && horas > 48 };
    return base;
  } catch {
    return base;
  }
}

/* ---------- Entrada del proveedor ---------- */

export async function cargarZonaAemet(zona: ZonaConfig, apiKey: string): Promise<ZonaPrevision> {
  const puntos: PuntoPrevision[] = [];

  for (const p of zona.puntos) {
    if (!p.municipioId) {
      console.warn(`[${zona.id}] punto "${p.id}" sin municipioId: omitido`);
      continue;
    }
    const resp = await aemetDatos<MunicipioResp[]>(
      `/prediccion/especifica/municipio/diaria/${p.municipioId}`,
      apiKey,
    );
    const dias = resp[0].prediccion.dia.map(diaDesdeAemet);

    if (zona.isoceroFallback) {
      try {
        const iso = await isoceroDiarioOpenMeteo(p.lat, p.lon);
        for (const d of dias) {
          const metros = iso.get(d.fecha);
          if (metros !== undefined) d.isocero = { metros, fuente: "open-meteo" };
        }
      } catch (e) {
        console.warn(`[${zona.id}] isocero no disponible para ${p.id}:`, e);
      }
    }
    puntos.push({ id: p.id, nombre: p.nombre, dias });
  }

  if (puntos.length === 0) throw new Error(`[${zona.id}] ningún punto válido`);

  const aludes = zona.aludes ? await estadoAludes(zona.aludes.paginaUrl, zona.aludes.boletinUrl) : null;

  return {
    zona: zona.id,
    nombre: zona.nombre,
    altaMontana: zona.altaMontana,
    actualizado: new Date().toISOString(),
    puntos,
    aludes,
    atribucion: ATRIBUCION,
  };
}
