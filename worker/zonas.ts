/**
 * Registro de zonas. Para añadir una zona (o, más adelante, los Alpes) se añade
 * una entrada; si usa otro proveedor de aludes, se añade su adaptador.
 */

export const ALTITUDES = [3000, 2500, 2000, 1500, 1000];

export interface PuntoConfig {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  altitudBase: number; // altitud del lugar (informativa)
  /** Altitud a la que se calcula el resumen diario (isla). Debe estar en `altitudes`. */
  altitudRef: number;
  altitudes: number[];
}

export interface ZonaConfig {
  id: string;
  nombre: string;
  /** Solo las zonas de alta montaña pueden mostrar aludes en /meteo/. */
  altaMontana: boolean;
  puntos: PuntoConfig[];
  /**
   * Boletín del Centro de Aludes de Aragón. `regionIds`: prefijos de las regiones a incluir.
   * OBLIGATORIO rellenarlo al ver el XML real: vacío = no se publica ningún boletín (medida de seguridad).
   */
  aludes?: { regionIds: string[] };
}

// Puntos de ejemplo: sustituir/ampliar por los de tus rutas.
export const ZONAS: ZonaConfig[] = [
  {
    id: "pirineo-oscense",
    nombre: "Pirineo oscense",
    altaMontana: true,
    puntos: [
      { id: "benasque", nombre: "Benasque", lat: 42.604, lon: 0.523, altitudBase: 1138, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "jaca", nombre: "Jaca", lat: 42.571, lon: -0.549, altitudBase: 820, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "ainsa", nombre: "Aínsa", lat: 42.431, lon: -0.149, altitudBase: 580, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "arcaros", nombre: "Arcarós", lat: 42.655, lon: -0.298, altitudBase: 1335, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "biescas", nombre: "Biescas", lat: 42.661, lon: -0.312, altitudBase: 627, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "bielsa", nombre: "Bielsa", lat: 42.566, lon: 0.412, altitudBase: 970, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "broto", nombre: "Broto", lat: 42.521, lon: -0.345, altitudBase: 905, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "burgui", nombre: "Burgui", lat: 42.822, lon: -0.741, altitudBase: 870, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "camp", nombre: "Camp", lat: 42.743, lon: 0.251, altitudBase: 1570, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "fanlo", nombre: "Fanlo", lat: 42.464, lon: -0.194, altitudBase: 915, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "gistain", nombre: "Gistaín", lat: 42.690, lon: -0.389, altitudBase: 1150, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "panticosa", nombre: "Panticosa", lat: 42.717, lon: -0.277, altitudBase: 1180, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "plan", nombre: "Pla", lat: 42.439, lon: 0.270, altitudBase: 1495, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "puertolas", nombre: "Puértolas", lat: 42.342, lon: 0.138, altitudBase: 850, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "sallent", nombre: "Sallent de Gállego", lat: 42.775, lon: -0.337, altitudBase: 1305, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "satue", nombre: "Satué", lat: 42.717, lon: -0.489, altitudBase: 1115, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "torla", nombre: "Torla", lat: 42.600, lon: -0.479, altitudBase: 1360, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "tramacastilla", nombre: "Tramacastilla de Tena", lat: 42.722, lon: -0.367, altitudBase: 1327, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "unchastegui", nombre: "Unchastegui", lat: 42.906, lon: -0.608, altitudBase: 1180, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "useros", nombre: "Useros", lat: 42.874, lon: -0.823, altitudBase: 1105, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "valcarlos", nombre: "Valcarlos", lat: 42.950, lon: -1.283, altitudBase: 760, altitudRef: 1500, altitudes: ALTITUDES },
      { id: "yebra", nombre: "Yébra de Basa", lat: 42.717, lon: -0.541, altitudBase: 905, altitudRef: 1500, altitudes: ALTITUDES },
    ],
    aludes: { regionIds: ["ES-AR"] },
  },
];

/** Boletín más reciente (CAAML v6 en JSON) del Centro de Aludes; región ES-AR. Verificado con la app oficial de boletines. */
export const ALUDES_XML_POR_DEFECTO = "https://static-aludes.aragon.es/bulletins/latest/ES-AR_es_CAAMLv6.json";
export const ALUDES_HOME = "https://aludes.aragon.es/";
