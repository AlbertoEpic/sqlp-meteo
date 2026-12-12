import type { Cielo, Icono } from "./types";

/** [códigos WMO, descripción, icono, severidad] */
const TABLA: [number[], string, Icono, number][] = [
  [[0], "Despejado", "sun", 0],
  [[1], "Mayormente despejado", "sun", 1],
  [[2], "Parcialmente nuboso", "partly", 2],
  [[3], "Cubierto", "cloud", 3],
  [[45, 48], "Niebla", "fog", 4],
  [[51, 53, 55, 56, 57], "Llovizna", "rain", 5],
  [[61, 63, 65, 66, 67], "Lluvia", "rain", 6],
  [[80, 81, 82], "Chubascos", "rain", 6],
  [[71, 73, 75, 77], "Nieve", "snow", 7],
  [[85, 86], "Chubascos de nieve", "snow", 7],
  [[95, 96, 99], "Tormenta", "storm", 8],
];

const buscar = (c: number) => TABLA.find(([codes]) => codes.includes(c));
export const severidad = (c: number): number => buscar(c)?.[3] ?? 0;

export function cielo(codigo: number): Cielo {
  const f = buscar(codigo);
  return { codigo, descripcion: f?.[1] ?? "Desconocido", icono: f?.[2] ?? "cloud" };
}

/** Código más severo de una lista (null si está vacía). */
export const peor = (codigos: number[]): number | null =>
  codigos.length ? codigos.reduce((a, b) => (severidad(b) > severidad(a) ? b : a)) : null;
