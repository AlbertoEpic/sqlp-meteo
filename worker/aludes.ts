import { XMLParser } from "fast-xml-parser";
import type {
  AludesResumen, AludesZona, BoletinAludes, Limite, Periodo, PeligroAludes, ProblemaAludes,
  RangoAltitud, Seccion, TextoSeccion,
} from "./types";
import { ALUDES_HOME } from "./zonas";

/**
 * Boletín del Centro de Aludes de Aragón (software Albina), publicado como XML CAAML.
 * El parser es independiente de la versión: lee por nombre local de elemento y admite
 * CAAML v5 (ObsCollection/Bulletin) y v6 (bulletins/bulletin).
 * ATENCIÓN: se escribió a partir de ejemplos públicos de otros servicios Albina; NO se ha
 * validado con el XML real de Aragón (no estaba accesible). Ver la guía para verificarlo.
 */

export const FUENTE_ALUDES = "Centro de Aludes de Aragón (Protección Civil, Gobierno de Aragón)";

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true,
  textNodeName: "#text", parseTagValue: false, parseAttributeValue: false, trimValues: true,
});

/* ---------- Utilidades de recorrido ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const asArr = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : isObj(v) && typeof v["#text"] === "string" ? v["#text"].trim() : "");

/** Nodos descendientes cuyo nombre (sin prefijo) cumple `re`. No desciende dentro de un nodo encontrado. */
function findAll(node: unknown, re: RegExp, out: unknown[] = []): unknown[] {
  if (Array.isArray(node)) { node.forEach((n) => findAll(n, re, out)); return out; }
  if (!isObj(node)) return out;
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith("@_") || k === "#text") continue;
    if (re.test(k)) asArr(v).forEach((x) => out.push(x)); else findAll(v, re, out);
  }
  return out;
}
const first = (n: unknown, re: RegExp) => text(findAll(n, re)[0]);

function attr(n: unknown, ...names: string[]): string | null {
  if (!isObj(n)) return null;
  for (const k of Object.keys(n)) {
    if (k.startsWith("@_") && names.some((x) => x.toLowerCase() === k.slice(2).toLowerCase())) {
      const v = n[k];
      if (typeof v === "string" && v) return v;
    }
  }
  return null;
}

/* ---------- Normalización ---------- */

const NIVELES = ["", "Débil", "Limitado", "Notable", "Fuerte", "Muy fuerte"];
const NIVEL_TXT: Record<string, number> = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
const clave = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

const nivel = (raw: string): number | null => {
  const k = clave(raw);
  if (k in NIVEL_TXT) return NIVEL_TXT[k];
  const n = Number(k);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
};

const PROBLEMAS: Record<string, string> = {
  new_snow: "Nieve reciente", wind_slab: "Placa de viento", persistent_weak_layers: "Capas débiles persistentes",
  wet_snow: "Nieve húmeda", gliding_snow: "Aludes de fondo", cornices: "Cornisas",
  favourable_situation: "Situación favorable", no_distinct_avalanche_problem: "Sin problema claro",
};
const TENDENCIA: Record<string, string> = { increasing: "Aumento del peligro", steady: "Peligro estable", decreasing: "Descenso del peligro" };
const ASPECTOS: Record<string, string> = { SW: "SO", W: "O", NW: "NO" };

const limite = (s: string): Limite | null => {
  const t = s.trim().toLowerCase();
  if (t === "treeline") return "treeline";
  const n = Number(t);
  return t !== "" && Number.isFinite(n) ? n : null;
};

function altitud(n: unknown): RangoAltitud {
  const r: RangoAltitud = {};
  const el = findAll(n, /^elevation$/i)[0]; // v6
  if (el) {
    const lo = limite(first(el, /^lowerBound$/i)); const up = limite(first(el, /^upperBound$/i));
    if (lo !== null) r.min = lo;
    if (up !== null) r.max = up;
    return r;
  }
  const href = attr(findAll(n, /^validElevation$/i)[0], "href"); // v5: ElevationRange_1800Hi / _TreelineLw
  const m = href ? /ElevationRange_(Treeline|\d+)(Hi|Lw)/i.exec(href) : null;
  if (m) {
    const v: Limite = /treeline/i.test(m[1]) ? "treeline" : Number(m[1]);
    if (/hi/i.test(m[2])) r.min = v; else r.max = v;
  }
  return r;
}

function periodo(n: unknown): Periodo {
  const t = clave(first(n, /^validTimePeriod$/i));
  return t === "earlier" ? "manana" : t === "later" ? "tarde" : "dia";
}

function orientaciones(n: unknown): string[] {
  const out: string[] = [];
  const add = (raw: string) => raw.split(/[\s,]+/).filter(Boolean).forEach((x) => out.push(x.toUpperCase()));
  for (const a of findAll(n, /^(aspect|validAspect)$/i)) {
    const href = attr(a, "href"); const m = href ? /AspectRange_(\w+)/i.exec(href) : null;
    add(m ? m[1] : text(a));
  }
  for (const a of findAll(n, /^aspects$/i)) add(text(a));
  return [...new Set(out)].map((x) => ASPECTOS[x] ?? x);
}

/* ---------- Textos (resumen, actividad, manto, tendencia...) ---------- */

function seccion(ruta: string, k: string): Seccion {
  const s = `${ruta}/${k}`.toLowerCase();
  if (/tendency/.test(s)) return "tendencia";
  if (/snowpack/.test(s)) return "manto";
  if (/activity/.test(s)) return "actividad";
  if (/weather/.test(s)) return "tiempo";
  if (/travel|advisory/.test(s)) return "consejos";
  if (/general|headline/.test(s) || (/^highlights?$/i.test(k) && ruta === "")) return "resumen";
  return "otros";
}

function textos(n: unknown, ruta: string[] = [], out: Partial<Record<Seccion, TextoSeccion>> = {}) {
  if (Array.isArray(n)) { n.forEach((x) => textos(x, ruta, out)); return out; }
  if (!isObj(n)) return out;
  for (const [k, v] of Object.entries(n)) {
    if (k.startsWith("@_") || k === "#text") continue;
    const t = text(v);
    if (/(highlights?|comment)$/i.test(k) && t) {
      const r = ruta.join("/");
      if (/problem/i.test(r)) continue; // los comentarios de cada problema se leen aparte
      const sec = seccion(r, k);
      const dest = (out[sec] ??= {});
      if (sec === "resumen" || /highlights?$/i.test(k)) dest.resumen = dest.resumen ? `${dest.resumen} ${t}` : t;
      else dest.detalle = dest.detalle ? `${dest.detalle} ${t}` : t;
    } else textos(v, [...ruta, k], out);
  }
  return out;
}

/* ---------- Boletín ---------- */

function parseBoletin(b: unknown): BoletinAludes {
  const regiones = findAll(b, /^(region|locRef)$/i).map((r) => {
    const id = attr(r, "regionID", "href") ?? "";
    return { id, nombre: first(r, /^name$/i) || id };
  });

  const peligro: PeligroAludes[] = findAll(b, /^dangerRating$/i).flatMap((d) => {
    const nv = nivel(first(d, /^mainValue$/i));
    return nv === null ? [] : [{ nivel: nv, nombre: NIVELES[nv], altitud: altitud(d), periodo: periodo(d) }];
  });

  const problemas: ProblemaAludes[] = findAll(b, /^(avalancheProblem|avProblem)$/i).map((p) => {
    const tipo = clave(first(p, /^(problemType|type)$/i));
    return {
      tipo, nombre: PROBLEMAS[tipo] ?? (tipo.replace(/_/g, " ") || "Problema"),
      altitud: altitud(p), orientaciones: orientaciones(p), periodo: periodo(p),
      frecuencia: first(p, /^frequency$/i) || null,
      tamano: first(p, /^avalancheSize$/i) || null,
      estabilidad: first(p, /^snowpackStability$/i) || null,
      comentario: first(p, /^comment$/i) || null,
    };
  });

  const tend = clave(first(b, /^tendencyType$/i));
  return {
    id: attr(b, "bulletinID", "id") ?? "",
    regiones,
    publicado: first(b, /^(publicationTime|dateTimeReport)$/i) || null,
    validoDesde: first(b, /^(startTime|beginPosition)$/i) || null,
    validoHasta: first(b, /^(endTime|endPosition)$/i) || null,
    peligro, problemas, textos: textos(b), tendencia: TENDENCIA[tend] ?? null,
  };
}

/* ---------- Zona ---------- */

const HORA = 3_600_000;
const ms = (iso: string | null) => (iso ? Date.parse(iso) : NaN);
const fechaMadrid = (iso: string | null): string | null =>
  iso && Number.isFinite(ms(iso)) ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date(iso)) : null;

export const sinDatosAludes = (habilitado: boolean): AludesZona => ({
  fuente: FUENTE_ALUDES, homeUrl: ALUDES_HOME, habilitado, formato: "desconocido", estado: "desconocido",
  elaborado: null, obsoleto: false, publicado: null, validoDesde: null, validoHasta: null, peligroMax: null, boletines: [],
});

/**
 * activa: dentro de la validez (+6 h de cortesía). Pasada la validez: activa pero obsoleta hasta 14 días;
 * a partir de ahí se considera campaña finalizada. Sin boletines: desconocido (no se puede distinguir de una caída).
 */
export function reevaluar(z: AludesZona, ahora = new Date()): AludesZona {
  if (!z.boletines.length) return { ...z, estado: "desconocido", obsoleto: false };
  const hastas = z.boletines.map((b) => ms(b.validoHasta) || ms(b.publicado) + 36 * HORA).filter(Number.isFinite);
  const hasta = hastas.length ? Math.max(...hastas) : NaN;
  if (!Number.isFinite(hasta)) return { ...z, estado: "desconocido", obsoleto: false };
  const t = ahora.getTime();
  if (t <= hasta + 6 * HORA) return { ...z, estado: "activa", obsoleto: false };
  if (t - hasta <= 14 * 24 * HORA) return { ...z, estado: "activa", obsoleto: true };
  return { ...z, estado: "finalizada", obsoleto: false };
}

/* ---------- CAAML v6 en JSON (formato real que publica Aragón) ---------- */

const str = (v: unknown): string => (typeof v === "string" ? v.replace(/<br\s*\/?>/gi, "\n").trim() : typeof v === "number" ? String(v) : "");
const rec = (v: unknown): Record<string, unknown> => (isObj(v) ? v : {});

function altitudJson(e: unknown): RangoAltitud {
  const o = rec(e), r: RangoAltitud = {};
  const lo = limite(str(o.lowerBound)), up = limite(str(o.upperBound));
  if (lo !== null) r.min = lo;
  if (up !== null) r.max = up;
  return r;
}
const periodoJson = (v: unknown): Periodo => {
  const t = clave(str(v));
  return t === "earlier" ? "manana" : t === "later" ? "tarde" : "dia";
};
function seccionJson(v: unknown): TextoSeccion | undefined {
  const o = rec(Array.isArray(v) ? v[0] : v);
  const resumen = str(o.highlights), detalle = str(o.comment);
  return resumen || detalle ? { ...(resumen && { resumen }), ...(detalle && { detalle }) } : undefined;
}

function parseBoletinJson(b: Record<string, unknown>): BoletinAludes {
  const vt = rec(b.validTime);
  const tendencia = rec(Array.isArray(b.tendency) ? b.tendency[0] : b.tendency);
  const textosB: Partial<Record<Seccion, TextoSeccion>> = {};
  for (const [sec, v] of [["actividad", b.avalancheActivity], ["manto", b.snowpackStructure], ["tiempo", b.weatherForecast], ["consejos", b.travelAdvisory], ["tendencia", b.tendency]] as const) {
    const t = seccionJson(v);
    if (t) textosB[sec] = t;
  }
  return {
    id: str(b.bulletinID),
    regiones: (Array.isArray(b.regions) ? b.regions : []).map((r) => ({ id: str(rec(r).regionID), nombre: str(rec(r).name) || str(rec(r).regionID) })),
    publicado: str(b.publicationTime) || null,
    validoDesde: str(vt.startTime) || null,
    validoHasta: str(vt.endTime) || null,
    peligro: (Array.isArray(b.dangerRatings) ? b.dangerRatings : []).flatMap((d) => {
      const nv = nivel(str(rec(d).mainValue));
      return nv === null ? [] : [{ nivel: nv, nombre: NIVELES[nv], altitud: altitudJson(rec(d).elevation), periodo: periodoJson(rec(d).validTimePeriod) }];
    }),
    problemas: (Array.isArray(b.avalancheProblems) ? b.avalancheProblems : []).map((p) => {
      const o = rec(p), tipo = clave(str(o.problemType));
      const asp = (Array.isArray(o.aspects) ? o.aspects : []).map((a) => str(a).toUpperCase());
      return {
        tipo, nombre: PROBLEMAS[tipo] ?? (tipo.replace(/_/g, " ") || "Problema"),
        altitud: altitudJson(o.elevation), orientaciones: [...new Set(asp)].map((x) => ASPECTOS[x] ?? x),
        periodo: periodoJson(o.validTimePeriod),
        frecuencia: str(o.frequency) || null, tamano: str(o.avalancheSize) || null,
        estabilidad: str(o.snowpackStability) || null, comentario: str(o.comment) || null,
      };
    }),
    textos: textosB,
    tendencia: TENDENCIA[clave(str(tendencia.tendencyType))] ?? null,
  };
}

export function parsearCaaml(contenido: string, regionIds: string[] = [], ahora = new Date()): AludesZona {
  let formato: AludesZona["formato"];
  let boletines: BoletinAludes[];
  if (contenido.trimStart().startsWith("{")) {
    const doc = JSON.parse(contenido) as { bulletins?: unknown };
    formato = Array.isArray(doc.bulletins) ? "caaml-v6" : "desconocido";
    boletines = (Array.isArray(doc.bulletins) ? doc.bulletins : []).filter(isObj).map(parseBoletinJson);
  } else {
    const doc = parser.parse(contenido) as Record<string, unknown>;
    formato = "ObsCollection" in doc ? "caaml-v5" : "bulletins" in doc ? "caaml-v6" : "desconocido";
    boletines = findAll(doc, /^bulletin$/i).filter(isObj).map(parseBoletin);
  }
  if (regionIds.length) boletines = boletines.filter((b) => b.regiones.some((r) => regionIds.some((id) => r.id.startsWith(id))));

  const fechas = (k: "publicado" | "validoDesde" | "validoHasta") => boletines.map((b) => b[k]).filter((x): x is string => !!x && Number.isFinite(ms(x)));
  const max = (a: string[]) => (a.length ? a.reduce((x, y) => (ms(y) > ms(x) ? y : x)) : null);
  const min = (a: string[]) => (a.length ? a.reduce((x, y) => (ms(y) < ms(x) ? y : x)) : null);
  const publicado = max(fechas("publicado"));
  const niveles = boletines.flatMap((b) => b.peligro.map((p) => p.nivel));

  return reevaluar({
    ...sinDatosAludes(true), formato, publicado, elaborado: fechaMadrid(publicado),
    validoDesde: min(fechas("validoDesde")), validoHasta: max(fechas("validoHasta")),
    peligroMax: niveles.length ? Math.max(...niveles) : null, boletines,
  }, ahora);
}

export async function cargarAludes(url: string, regionIds: string[]): Promise<AludesZona> {
  const r = await fetch(url, { headers: { accept: "application/json,application/xml,text/xml" } });
  if (!r.ok) throw new Error(`Aludes Aragón: HTTP ${r.status}`);
  return parsearCaaml(await r.text(), regionIds);
}

export const resumenAludes = (z: AludesZona): AludesResumen => ({
  estado: z.estado, elaborado: z.elaborado, obsoleto: z.obsoleto,
  boletinUrl: z.homeUrl, peligroMax: z.peligroMax, fuente: z.fuente,
});
