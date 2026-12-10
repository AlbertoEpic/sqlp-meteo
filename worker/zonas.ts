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
      { id: "ainsa", nombre: "Aínsa", municipioId: "22010", lat: 42.431, lon: -0.149 },
      { id: "arcaros", nombre: "Arcarós", municipioId: "22029", lat: 42.655, lon: -0.298 },
      { id: "biescas", nombre: "Biescas", municipioId: "22065", lat: 42.661, lon: -0.312 },
      { id: "bielsa", nombre: "Bielsa", municipioId: "22068", lat: 42.566, lon: 0.412 },
      { id: "broto", nombre: "Broto", municipioId: "22089", lat: 42.521, lon: -0.345 },
      { id: "burgui", nombre: "Burgui", municipioId: "22098", lat: 42.822, lon: -0.741 },
      { id: "camp", nombre: "Camp", municipioId: "22106", lat: 42.743, lon: 0.251 },
      { id: "fanlo", nombre: "Fanlo", municipioId: "22118", lat: 42.464, lon: -0.194 },
      { id: "gistaín", nombre: "Gistaín", municipioId: "22133", lat: 42.690, lon: -0.389 },
      { id: "panticosa", nombre: "Panticosa", municipioId: "22221", lat: 42.717, lon: -0.277 },
      { id: "plan", nombre: "Pla", municipioId: "22234", lat: 42.439, lon: 0.270 },
      { id: "puertolas", nombre: "Puértolas", municipioId: "22244", lat: 42.342, lon: 0.138 },
      { id: "sallent", nombre: "Sallent de Gállego", municipioId: "22267", lat: 42.767, lon: -0.306 },
      { id: "satue", nombre: "Satué", municipioId: "22274", lat: 42.717, lon: -0.489 },
      { id: "torla", nombre: "Torla", municipioId: "22295", lat: 42.600, lon: -0.479 },
      { id: "tramacastilla", nombre: "Tramacastilla de Tena", municipioId: "22299", lat: 42.722, lon: -0.367 },
      { id: "unchastegui", nombre: "Unchastegui", municipioId: "22308", lat: 42.906, lon: -0.608 },
      { id: "useros", nombre: "Useros", municipioId: "22310", lat: 42.874, lon: -0.823 },
      { id: "valcarlos", nombre: "Valcarlos", municipioId: "22318", lat: 42.950, lon: -1.283 },
      { id: "yebra", nombre: "Yébra de Basa", municipioId: "22326", lat: 42.717, lon: -0.541 },
    ],
    aludes: {
      paginaUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana?p=arn1&w=1",
      boletinUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes",
    },
  },
];
