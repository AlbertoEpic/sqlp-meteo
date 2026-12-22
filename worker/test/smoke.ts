/**
 * Prueba de humo con datos SINTÉTICOS (no son respuestas reales de Open-Meteo ni de Aragón).
 * Comprueba la lógica de agregación y que el parser entiende las estructuras CAAML v5 y v6 asumidas.
 * Ejecutar: pnpm exec tsx worker/test/smoke.ts   (o `pnpm test` dentro de meteo-worker)
 */
/* Mini-aserciones propias: evitan depender de @types/node (chocarían con los tipos de Workers). */
const assert = {
  equal(a: unknown, b: unknown, msg = "") { if (a !== b) throw new Error(`${msg} esperado ${String(b)}, recibido ${String(a)}`); },
  ok(v: unknown, msg = "") { if (!v) throw new Error(`falló: ${msg}`); },
  deepEqual(a: unknown, b: unknown, msg = "") { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, recibido ${JSON.stringify(a)}`); },
};
import { construirPunto, type Horario } from "../src/openmeteo";
import { construirHorario, cortarDia } from "../src/horario";
import { parsearCaaml, reevaluar } from "../src/aludes";
import { ALTITUDES, ZONAS, type PuntoConfig } from "../src/zonas";
import { aludes } from "../../src/lib/render";
import { detalleDia } from "../../src/lib/dia";

/* ---- Open-Meteo sintético: 7 días pasados + 7 previstos, horario, 5 altitudes ---- */
const OFF = 168; // horas pasadas (7 días); "hoy" = 2026-12-10
const N = OFF + 168;
const time = Array.from({ length: N }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 3 + Math.floor(i / 24), i % 24));
  return d.toISOString().slice(0, 13) + ":00";
});
const nieveEn = (i: number) => (i >= OFF + 40 && i < OFF + 46) || (i >= OFF - 60 && i < OFF - 50);
const horario = (alt: number): Horario => ({
  time,
  temperature_2m: time.map((_, i) => -5 + (2000 - alt) / 160 + 3 * Math.sin((i % 24) / 24 * 2 * Math.PI)),
  apparent_temperature: time.map((_, i) => -8 + (2000 - alt) / 160 + 3 * Math.sin((i % 24) / 24 * 2 * Math.PI)),
  relative_humidity_2m: time.map(() => 70),
  precipitation: time.map((_, i) => (nieveEn(i) ? 1 : 0)),
  snowfall: time.map((_, i) => (nieveEn(i) ? 1.5 : 0)),
  snow_depth: time.map((_, i) => 0.2 + (i > OFF - 50 ? 0.1 : 0)),
  weather_code: time.map((_, i) => (nieveEn(i) ? 73 : 2)),
  cloud_cover_low: time.map(() => 20), cloud_cover_mid: time.map(() => 30), cloud_cover_high: time.map(() => 40),
  wind_speed_10m: time.map(() => 18), wind_direction_10m: time.map(() => 270), wind_gusts_10m: time.map((_, i) => 30 + (i % 5)),
  freezing_level_height: time.map(() => 1800),
  sunshine_duration: time.map((_, i) => (i % 24 >= 8 && i % 24 < 17 ? 3000 : 0)),
});
const diario = {
  time: Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10)),
  sunrise: Array.from({ length: 14 }, (_, i) => `${new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10)}T08:22`),
  sunset: Array.from({ length: 14 }, (_, i) => `${new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10)}T17:27`),
};
const punto: PuntoConfig = { id: "t", nombre: "Test", lat: 42.6, lon: 0.5, altitudBase: 1138, altitudRef: 1500, altitudes: ALTITUDES };
assert.deepEqual(ZONAS.find((z) => z.id === "pirineo-oscense")?.puntos.map((p) => p.id), [
  "benasque", "jaca", "ainsa", "arcaros", "biescas", "bielsa", "broto", "burgui", "camp", "fanlo", "gistain",
  "panticosa", "plan", "puertolas", "sallent", "satue", "torla", "tramacastilla", "unchastegui", "useros", "valcarlos", "yebra",
], "puntos de Pirineo oscense");
const d = construirPunto(punto, ALTITUDES.map(horario), new Date("2026-12-10T08:00:00Z"), diario);

assert.equal(d.horas.length, 56, "56 intervalos de 3 h desde hoy");
assert.equal(d.horas[0], "2026-12-10T00:00", "empieza hoy 00:00");
assert.equal(d.niveles.length, 5);
assert.equal(d.dias.length, 7);
assert.ok(d.niveles[0].temp[0]! < d.niveles[4].temp[0]!, "más frío arriba");
assert.equal(d.dias[1].nieve > 0, true, "nieve el día 2");
assert.equal(d.dias[1].cielo?.icono, "snow");
assert.equal(d.dias[1].cielo?.descripcion, "Nieve moderada");
assert.equal(d.dias[0].isocero?.metros, 1800);
const sumaPrecip = d.niveles[0].precip.reduce((a, b) => a + b, 0);
assert.ok(Math.abs(sumaPrecip - 6) < 0.2, `precipitación total conservada (${sumaPrecip})`);
const n0 = d.niveles[0];
assert.equal(n0.sensacion.length, 56);
assert.equal(n0.humedad[0], 70);
assert.equal(n0.espesor[0], 30, "espesor en cm (0,3 m)");
assert.equal(n0.pasado.horas.length, 56, "7 días pasados en intervalos de 3 h");
assert.ok(n0.pasado.horas[n0.pasado.horas.length - 1] < "2026-12-10T09:00", "el pasado termina antes del intervalo actual");
assert.ok(n0.pasado.nieve.reduce((a, b) => a + b, 0) > 0, "nevó en el pasado reciente");
assert.equal(d.sol.length, 7);
assert.equal(d.sol[0].sale, "08:22");
assert.ok((d.dias[0].horasSol ?? 0) > 6, "horas de sol del día");
const ph = construirHorario(punto, ALTITUDES.map(horario), new Date("2026-12-10T08:00:00Z"), diario);
assert.equal(ph.horas.length, 168, "168 horas previstas");
assert.equal(ph.series.length, 5);
const dh = cortarDia(ph, "2026-12-11", 1500);
assert.ok(dh !== null, "día recortado");
assert.equal(dh!.horas.length, 24);
assert.equal(dh!.horas[0], "2026-12-11T00:00");
assert.equal(dh!.serie.temp.length, 24);
assert.equal(dh!.soleado[10], 50, "minutos de sol a las 10 h");
assert.equal(dh!.sol?.sale, "08:22");
const detalleEstrecho = detalleDia(dh!, 1, 284);
assert.equal((detalleEstrecho.match(/role="img" aria-label="Tiempo y temperatura de/g) ?? []).length, 1, "24 horas en una sola fila");
for (let h = 0; h < 24; h++) {
  assert.ok(detalleEstrecho.includes(`>${String(h).padStart(2, "0")}</th>`), `hora ${h} visible`);
}
const detalleTresHoras = detalleDia(dh!, 3, 284);
for (let h = 0; h < 24; h += 3) {
  assert.ok(detalleTresHoras.includes(`>${String(h).padStart(2, "0")}</th>`), `tramo ${h} visible`);
}
assert.equal(cortarDia(ph, "2026-12-11", 1234), null, "altitud inexistente");
assert.equal(cortarDia(ph, "2027-01-01", 1500), null, "día inexistente");
console.log("Open-Meteo (sintético): OK");

/* ---- CAAML v6 sintético ---- */
const v6 = `<?xml version="1.0"?>
<bulletins xmlns="http://caaml.org/Schemas/V6.0/Profiles/BulletinEAWS">
 <bulletin bulletinID="b1" lang="es">
  <publicationTime>2026-12-10T16:00:00Z</publicationTime>
  <validTime><startTime>2026-12-10T23:00:00Z</startTime><endTime>2026-12-11T23:00:00Z</endTime></validTime>
  <region regionID="ES-AR-HU-01"><name>Ribagorza</name></region>
  <dangerRating><mainValue>considerable</mainValue><elevation uom="m"><lowerBound>treeline</lowerBound></elevation><validTimePeriod>all_day</validTimePeriod></dangerRating>
  <dangerRating><mainValue>moderate</mainValue><elevation uom="m"><upperBound>treeline</upperBound></elevation><validTimePeriod>all_day</validTimePeriod></dangerRating>
  <avalancheProblem><problemType>wind_slab</problemType><elevation uom="m"><lowerBound>2200</lowerBound></elevation><validTimePeriod>all_day</validTimePeriod><aspects>N</aspects><aspects>NW</aspects><frequency>many</frequency><avalancheSize>2</avalancheSize></avalancheProblem>
  <avalancheActivity><highlights>Placas de viento en cotas altas.</highlights><comment>Detalle de la actividad.</comment></avalancheActivity>
  <snowpackStructure><highlights>Manto irregular.</highlights></snowpackStructure>
  <tendency><tendencyType>steady</tendencyType><highlights>Sin cambios.</highlights></tendency>
 </bulletin>
</bulletins>`;
const a6 = parsearCaaml(v6, [], new Date("2026-12-11T10:00:00Z"));
assert.equal(a6.formato, "caaml-v6");
assert.equal(a6.estado, "activa");
assert.equal(a6.peligroMax, 3);
assert.equal(a6.elaborado, "2026-12-10");
assert.equal(a6.boletines[0].peligro[0].altitud.min, "treeline");
assert.equal(a6.boletines[0].problemas[0].nombre, "Placa de viento");
assert.deepEqual(a6.boletines[0].problemas[0].orientaciones, ["N", "NO"]);
assert.equal(a6.boletines[0].problemas[0].altitud.min, 2200);
assert.equal(a6.boletines[0].textos.actividad?.detalle, "Detalle de la actividad.");
assert.equal(a6.boletines[0].tendencia, "Peligro estable");
const rosa = aludes(a6);
assert.ok(rosa.includes('aria-label="Orientaciones afectadas: N, NO"'), "orientaciones accesibles");
assert.equal((rosa.match(/fill="#f97316"/g) ?? []).length, 2, "dos sectores afectados en la rosa");
assert.equal((rosa.match(/fill-primary-100 dark:fill-primary-800 stroke-primary-200/g) ?? []).length, 6, "seis sectores no afectados");
assert.equal(parsearCaaml(v6, ["ES-CT"]).boletines.length, 0, "filtro por región");
assert.equal(reevaluar(a6, new Date("2026-12-20T10:00:00Z")).obsoleto, true);
assert.equal(reevaluar(a6, new Date("2027-02-01T10:00:00Z")).estado, "finalizada");
console.log("CAAML v6 (sintético): OK");

/* ---- CAAML v5 sintético ---- */
const v5 = `<?xml version="1.0"?>
<ObsCollection xmlns="http://caaml.org/Schemas/V5.0/Profiles/BulletinEAWS" xmlns:gml="http://www.opengis.net/gml" xmlns:xlink="http://www.w3.org/1999/xlink" xml:lang="es">
 <observations>
  <Bulletin gml:id="x1" xml:lang="es">
   <metaDataProperty><MetaData><dateTimeReport>2026-12-10T16:00:00Z</dateTimeReport></MetaData></metaDataProperty>
   <validTime><TimePeriod><beginPosition>2026-12-10T23:00:00Z</beginPosition><endPosition>2026-12-11T23:00:00Z</endPosition></TimePeriod></validTime>
   <locRef xlink:href="ES-AR-HU-01"/>
   <bulletinResultsOf><BulletinMeasurements>
    <dangerRatings>
     <DangerRating><validElevation xlink:href="ElevationRange_2200Hi"/><mainValue>3</mainValue></DangerRating>
     <DangerRating><validElevation xlink:href="ElevationRange_2200Lw"/><mainValue>2</mainValue></DangerRating>
    </dangerRatings>
    <avProblems><AvProblem><type>wind slab</type><validElevation xlink:href="ElevationRange_2200Hi"/><validAspect xlink:href="AspectRange_N"/></AvProblem></avProblems>
    <generalHeadlineComment>Placas de viento en cotas altas</generalHeadlineComment>
    <avActivityComment>Actividad natural.</avActivityComment>
    <snowpackStructureComment>Manto irregular.</snowpackStructureComment>
    <tendencyComment>Sin cambios.</tendencyComment>
   </BulletinMeasurements></bulletinResultsOf>
  </Bulletin>
 </observations>
</ObsCollection>`;
const a5 = parsearCaaml(v5, [], new Date("2026-12-11T10:00:00Z"));
assert.equal(a5.formato, "caaml-v5");
assert.equal(a5.peligroMax, 3);
assert.deepEqual(a5.boletines[0].regiones.map((r) => r.id), ["ES-AR-HU-01"]);
assert.equal(a5.boletines[0].peligro[0].altitud.min, 2200);
assert.equal(a5.boletines[0].peligro[1].altitud.max, 2200);
assert.equal(a5.boletines[0].problemas[0].tipo, "wind_slab");
assert.deepEqual(a5.boletines[0].problemas[0].orientaciones, ["N"]);
assert.equal(a5.boletines[0].textos.resumen?.resumen, "Placas de viento en cotas altas");
assert.equal(a5.boletines[0].textos.manto?.detalle, "Manto irregular.");
console.log("CAAML v5 (sintético): OK");
