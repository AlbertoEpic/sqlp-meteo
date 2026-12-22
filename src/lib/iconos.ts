/**
 * Iconos del tiempo: Meteocons de Bas Milius (MIT, https://meteocons.com). Los SVG están en public/iconos/.
 * Para cambiar el aspecto basta con cambiar ESTILO_ICONOS. Vista previa de los estilos:
 *   relleno:  https://basmilius.github.io/weather-icons/index-fill.html
 *   contorno: https://basmilius.github.io/weather-icons/index.html
 */
import { cielo } from "../../worker/src/cielo";

export type EstiloIconos = "fill" | "flat" | "line" | "monochrome";
export const ESTILO_ICONOS: EstiloIconos = "fill";
const RUTA = "/iconos";

/** Nombre del icono (sin extensión) para un código WMO, con variante de día o de noche. */
export function nombreIcono(codigo: number, dia: boolean): string {
  const dn = dia ? "day" : "night";
  switch (codigo) {
    case 0: return `clear-${dn}`;
    case 1: return `mostly-clear-${dn}`;
    case 2: return `partly-cloudy-${dn}`;
    case 3: return "overcast";
    case 45: case 48: return `fog-${dn}`;
    case 51: case 53: case 55: case 56: case 57: return "drizzle";
    case 61: case 80: return `partly-cloudy-${dn}-rain`;
    case 63: case 81: return "rain";
    case 65: case 82: return "extreme-rain";
    case 66: case 67: return "sleet";
    case 71: case 85: return `partly-cloudy-${dn}-snow`;
    case 73: case 86: return "snow";
    case 75: case 77: return "extreme-snow";
    case 95: case 96: case 99: return "thunderstorms-rain";
    default: return "overcast";
  }
}

export const urlIcono = (codigo: number, dia: boolean): string => `${RUTA}/${ESTILO_ICONOS}/${nombreIcono(codigo, dia)}.svg`;

/** <img> con texto alternativo (la descripción del código). */
export function iconoCodigo(codigo: number, dia: boolean, size = 32): string {
  const alt = cielo(codigo).descripcion + (dia ? "" : " (noche)");
  return `<img src="${urlIcono(codigo, dia)}" width="${size}" height="${size}" alt="${alt}" class="inline-block" decoding="async">`;
}

/** ¿Es de día a esa hora local ("YYYY-MM-DDTHH:MM")? Sin datos de sol, se asume de 7 a 19 h. */
export function esDia(hora: string, sol?: { sale: string; pone: string } | null): boolean {
  const t = hora.slice(11, 16);
  if (sol && sol.sale && sol.pone) return t >= sol.sale && t < sol.pone;
  const h = Number(t.slice(0, 2));
  return h >= 7 && h < 19;
}
