/**
 * Formato común v2. La isla y /meteo/ solo conocen estos tipos.
 * Fuentes: previsión → Open-Meteo (modelos meteorológicos nacionales);
 * aludes → Centro de Aludes de Aragón (CAAML por Open Data).
 */

export type Icono = "sun" | "partly" | "cloud" | "fog" | "rain" | "snow" | "storm";

export interface Cielo {
  codigo: number; // código WMO
  descripcion: string;
  icono: Icono;
}

/* ---------- Previsión ---------- */

/** Resumen diario a la altitud de referencia del punto. Compatible con la isla de v1. */
export interface DiaResumen {
  fecha: string; // YYYY-MM-DD (hora local)
  tMax: number | null;
  tMin: number | null;
  cielo: Cielo | null;
  probPrecipitacion: number | null; // no disponible: null
  cotaNieve: number | null; // no disponible: null
  isocero: { metros: number; fuente: "open-meteo" } | null;
  precipitacion: number; // mm
  nieve: number; // cm
  vientoMax: number | null; // km/h (rachas si existen)
  horasSol: number | null; // horas de sol del día (modelo)
}

/** Series de 3 h para una altitud. Cada posición i corresponde a PuntoDetalle.horas[i]. */
export interface NivelAltitud {
  altitud: number;
  temp: (number | null)[]; // °C (instantánea al inicio del intervalo)
  precip: number[]; // mm acumulados en el intervalo de 3 h
  nieve: number[]; // cm acumulados en el intervalo
  lluvia: number[]; // mm de lluvia (precip − equivalente en agua de la nieve)
  viento: { vel: (number | null)[]; dir: (number | null)[]; racha: (number | null)[] }; // km/h, grados de procedencia
  cielo: number[]; // código WMO más severo del intervalo
  sensacion: (number | null)[]; // sensación térmica, °C
  humedad: (number | null)[]; // humedad relativa, %
  espesor: (number | null)[]; // espesor de nieve estimado por el modelo, cm (NO es una medición)
  /** Últimos días (hasta 7) en intervalos de 3 h, anteriores al intervalo actual. Incluye lo ya transcurrido de hoy. */
  pasado: { horas: string[]; nieve: number[]; espesor: (number | null)[] };
}

export interface PuntoDetalle {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  altitudBase: number;
  altitudRef: number;
  actualizado: string; // ISO
  intervaloHoras: number; // 3
  horas: string[]; // "YYYY-MM-DDTHH:00" hora local
  isocero: (number | null)[]; // m
  nubes: { baja: (number | null)[]; media: (number | null)[]; alta: (number | null)[] }; // %
  niveles: NivelAltitud[]; // de mayor a menor altitud
  sol: { fecha: string; sale: string; pone: string }[]; // "HH:MM" hora local
  dias: DiaResumen[];
}

/* ---------- Detalle horario (vista de un día) ---------- */

/** Series horarias de los 7 días previstos para una altitud. */
export interface SerieHoraria {
  altitud: number;
  temp: (number | null)[]; sensacion: (number | null)[]; humedad: (number | null)[];
  precip: number[]; nieve: number[]; lluvia: number[]; // mm, cm, mm por hora
  vel: (number | null)[]; dir: (number | null)[]; racha: (number | null)[]; // km/h, grados de procedencia
  cielo: number[]; // código WMO
  espesor: (number | null)[]; // cm (modelo)
}
export interface PuntoHorario {
  id: string; nombre: string; actualizado: string;
  horas: string[]; // "YYYY-MM-DDTHH:00" hora local, 168 entradas
  isocero: (number | null)[];
  nubes: { baja: (number | null)[]; media: (number | null)[]; alta: (number | null)[] };
  soleado: (number | null)[]; // minutos de sol en la hora (0-60)
  sol: { fecha: string; sale: string; pone: string }[];
  series: SerieHoraria[];
}
/** Respuesta de /api/meteo/dia: un día (24 horas) a una altitud. */
export interface DiaHorario {
  punto: string; nombre: string; fecha: string; altitud: number; actualizado: string;
  sol: { sale: string; pone: string } | null;
  horas: string[];
  isocero: (number | null)[];
  nubes: PuntoHorario["nubes"];
  soleado: (number | null)[];
  serie: Omit<SerieHoraria, "altitud">;
}

/* ---------- Aludes (CAAML del Centro de Aludes de Aragón) ---------- */

export type Limite = number | "treeline";
export interface RangoAltitud {
  min?: Limite; // desde (por encima de)
  max?: Limite; // hasta (por debajo de)
}
export type Periodo = "dia" | "manana" | "tarde";

export interface PeligroAludes {
  nivel: number; // 1-5
  nombre: string; // Débil, Limitado, Notable, Fuerte, Muy fuerte
  altitud: RangoAltitud;
  periodo: Periodo;
}

export interface ProblemaAludes {
  tipo: string; // clave EAWS normalizada (wind_slab...)
  nombre: string;
  altitud: RangoAltitud;
  orientaciones: string[]; // N, NE, E, SE, S, SO, O, NO
  frecuencia: string | null;
  tamano: string | null;
  estabilidad: string | null;
  periodo: Periodo;
  comentario: string | null;
}

export type Seccion = "resumen" | "actividad" | "manto" | "tiempo" | "tendencia" | "consejos" | "otros";
export interface TextoSeccion {
  resumen?: string;
  detalle?: string;
}

export interface BoletinAludes {
  id: string;
  regiones: { id: string; nombre: string }[];
  publicado: string | null; // ISO
  validoDesde: string | null;
  validoHasta: string | null;
  peligro: PeligroAludes[];
  problemas: ProblemaAludes[];
  textos: Partial<Record<Seccion, TextoSeccion>>;
  tendencia: string | null; // tipo de tendencia traducido
}

export interface AludesZona {
  fuente: string;
  homeUrl: string; // única URL permitida para enlazar según su aviso legal
  habilitado: boolean; // interruptor ALUDES_ENABLED
  formato: "caaml-v5" | "caaml-v6" | "desconocido";
  estado: "activa" | "finalizada" | "desconocido";
  elaborado: string | null; // YYYY-MM-DD (hora de Madrid) de la última publicación
  obsoleto: boolean;
  publicado: string | null;
  validoDesde: string | null;
  validoHasta: string | null;
  peligroMax: number | null;
  boletines: BoletinAludes[];
}

/** Versión corta para la isla (compatible con v1: estado, elaborado, obsoleto, boletinUrl). */
export interface AludesResumen {
  estado: AludesZona["estado"];
  elaborado: string | null;
  obsoleto: boolean;
  boletinUrl: string;
  peligroMax: number | null;
  fuente: string;
}

/* ---------- Respuestas de la API ---------- */

export interface ZonaLigera {
  zona: string;
  nombre: string;
  altaMontana: boolean;
  actualizado: string; // el más antiguo entre sus puntos
  puntos: { id: string; nombre: string; altitudRef: number; dias: DiaResumen[] }[];
  aludes: AludesResumen | null;
  atribucion: string;
}
