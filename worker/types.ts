/**
 * Formato común. La isla y /meteo/ solo conocen estos tipos:
 * no saben qué proveedor hay detrás (hoy AEMET, mañana Alpes).
 */

export type Fuente = "aemet" | "open-meteo";

export interface DiaPrevision {
  fecha: string; // YYYY-MM-DD
  tMax: number | null; // °C
  tMin: number | null; // °C
  cielo: { codigo: string; descripcion: string } | null;
  probPrecipitacion: number | null; // % (máximo de las franjas del día)
  cotaNieve: number | null; // m (máximo de las franjas del día)
  /** Isocero. La fuente se indica siempre para poder etiquetarla en la UI. */
  isocero: { metros: number; fuente: Fuente } | null;
}

export interface PuntoPrevision {
  id: string;
  nombre: string;
  dias: DiaPrevision[];
}

export interface Aludes {
  /** "desconocido" = no se pudo determinar: la UI solo debe enlazar el boletín. */
  estado: "activa" | "finalizada" | "desconocido";
  /** Fecha de elaboración del boletín (ISO) si se pudo leer. */
  elaborado: string | null;
  /** true si el boletín tiene más de 48 h: la UI debe avisar de que puede estar desfasado. */
  obsoleto: boolean;
  boletinUrl: string;
  fuente: "AEMET";
}

export interface ZonaPrevision {
  zona: string;
  nombre: string;
  altaMontana: boolean;
  /** ISO del último refresco correcto. La UI marca como desactualizado si es muy antiguo. */
  actualizado: string;
  puntos: PuntoPrevision[];
  aludes: Aludes | null;
  atribucion: string;
}
