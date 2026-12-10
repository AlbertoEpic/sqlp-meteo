/**
 * Registro de zonas. Para añadir una zona (o, más adelante, los Alpes con otro
 * proveedor) se añade una entrada aquí y, si hace falta, un adaptador nuevo.
 */

export interface PuntoConfig {
  id: string;
  nombre: string;
  /**
   * Código INE de 5 dígitos del municipio (el listado /maestro/municipios de
   * AEMET OpenData suele mostrarlo como "idNNNNN"). RELLENAR: mientras esté
   * vacío el punto se omite.
   */
  municipioId: string;
  lat: number;
  lon: number;
}

export interface ZonaConfig {
  id: string;
  nombre: string;
  proveedor: "aemet";
  /** Zona de alta montaña: solo estas pueden mostrar el bloque de aludes en /meteo/. */
  altaMontana: boolean;
  /** Completar el isocero con Open-Meteo (NO oficial) cuando no venga de AEMET. */
  isoceroFallback: boolean;
  puntos: PuntoConfig[];
  aludes?: { paginaUrl: string; boletinUrl: string };
}

export const ZONAS: ZonaConfig[] = [
  {
    id: "pirineo-oscense",
    nombre: "Pirineo oscense",
    proveedor: "aemet",
    altaMontana: true,
    isoceroFallback: true,
    puntos: [
      { id: "benasque", nombre: "Benasque", municipioId: "22048", lat: 42.604, lon: 0.523 },
      { id: "jaca", nombre: "Jaca", municipioId: "22137", lat: 42.571, lon: -0.549 },
    ],
    aludes: {
      paginaUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana?p=arn1&w=1",
      boletinUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes",
    },
  },
];
