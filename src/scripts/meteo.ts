/**
 * Lógica de la página: selectores sincronizados con la URL (?zona=&punto=&alt=),
 * carga de datos desde el Worker y pintado con src/lib/render.ts.
 */
import type { AludesZona, PuntoDetalle } from "../../worker/types";
import { aludes as pintarAludes, esc, meteograma, resumen, seccionNieve, tabla } from "../lib/render";

/** Vacío = mismo origen (producción). En local, define PUBLIC_METEO_API=https://meteo.soloquedalopeor.com en .env */
const API = (import.meta.env.PUBLIC_METEO_API as string | undefined) ?? "";
const HORAS_ANTIGUO = 12;

interface ZonaInfo {
  id: string; nombre: string; altaMontana: boolean; atribucion: string;
  puntos: { id: string; nombre: string }[];
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
async function get<T>(ruta: string): Promise<T> {
  const r = await fetch(API + ruta);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

let zonas: ZonaInfo[] = [];
const cachePunto = new Map<string, Promise<PuntoDetalle>>();
let turno = 0; // descarta respuestas de peticiones antiguas

const selZona = el<HTMLSelectElement>("sel-zona");
const selPunto = el<HTMLSelectElement>("sel-punto");
const selAlt = el<HTMLSelectElement>("sel-alt");

const opciones = (items: { v: string; t: string }[], sel: string) =>
  items.map((i) => `<option value="${esc(i.v)}"${i.v === sel ? " selected" : ""}>${esc(i.t)}</option>`).join("");

function estado(txt: string, error = false) {
  const e = el("estado");
  e.textContent = txt;
  e.className = txt ? `rounded-lg border border-primary-200 dark:border-primary-700 p-3 text-sm ${error ? "font-semibold " : ""}text-primary-900 dark:text-primary-50` : "hidden";
}

function url() {
  const p = new URLSearchParams();
  if (selZona.value) p.set("zona", selZona.value);
  if (selPunto.value) p.set("punto", selPunto.value);
  if (selAlt.value) p.set("alt", selAlt.value);
  history.replaceState(null, "", `${location.pathname}?${p}`);
}

function cargarDetalle(zona: string, punto: string): Promise<PuntoDetalle> {
  const k = `${zona}/${punto}`;
  let p = cachePunto.get(k);
  if (!p) {
    p = get<PuntoDetalle>(`/api/meteo/punto?zona=${encodeURIComponent(zona)}&punto=${encodeURIComponent(punto)}`);
    p.catch(() => cachePunto.delete(k));
    cachePunto.set(k, p);
  }
  return p;
}

async function pintar(altPedida?: number) {
  const mi = ++turno;
  const zona = zonas.find((z) => z.id === selZona.value);
  if (!zona || !selPunto.value) return;
  estado("Cargando previsión…");
  try {
    const [d, az] = await Promise.all([
      cargarDetalle(zona.id, selPunto.value),
      zona.altaMontana ? get<AludesZona>(`/api/meteo/aludes?zona=${encodeURIComponent(zona.id)}`).catch(() => null) : Promise.resolve(null),
    ]);
    if (mi !== turno) return;
    const alts = d.niveles.map((n) => n.altitud);
    const alt = altPedida && alts.includes(altPedida) ? altPedida : alts.includes(Number(selAlt.value)) ? Number(selAlt.value) : d.altitudRef;
    selAlt.innerHTML = opciones(alts.map((a) => ({ v: String(a), t: `${a.toLocaleString("es-ES")} m` })), String(alt));
    const k = Math.max(0, alts.indexOf(alt));

    el("titulo-punto").textContent = `${d.nombre}, ${zona.nombre}`;
    el("slot-resumen").innerHTML = resumen(d, k);
    el("slot-nieve").innerHTML = seccionNieve(d, k);
    el("slot-meteograma").innerHTML = meteograma(d, k);
    el("slot-tabla").innerHTML = tabla(d, k);
    el("slot-aludes").innerHTML = zona.altaMontana ? pintarAludes(az) : "";

    const horas = (Date.now() - Date.parse(d.actualizado)) / 3_600_000;
    el("pie").textContent = `${zona.atribucion} Actualizado: ${new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(d.actualizado))}.`;
    estado(horas > HORAS_ANTIGUO ? `Los datos son de hace ${Math.round(horas)} h y pueden no estar al día.` : "");
    url();
  } catch {
    if (mi === turno) estado("No se ha podido cargar la previsión. Inténtalo de nuevo en unos minutos.", true);
  }
}

function elegirZona(id: string, punto?: string) {
  const z = zonas.find((x) => x.id === id) ?? zonas[0];
  selZona.innerHTML = opciones(zonas.map((x) => ({ v: x.id, t: x.nombre })), z.id);
  const pid = z.puntos.some((p) => p.id === punto) ? (punto as string) : z.puntos[0]?.id ?? "";
  selPunto.innerHTML = opciones(z.puntos.map((p) => ({ v: p.id, t: p.nombre })), pid);
}

async function iniciar() {
  try {
    zonas = await get<ZonaInfo[]>("/api/meteo/zonas");
    if (!zonas.length) throw new Error("sin zonas");
  } catch {
    estado("No se ha podido cargar la lista de zonas.", true);
    return;
  }
  const q = new URLSearchParams(location.search);
  elegirZona(q.get("zona") ?? "", q.get("punto") ?? undefined);
  await pintar(Number(q.get("alt")) || undefined);
}

selZona.addEventListener("change", () => { elegirZona(selZona.value); void pintar(); });
selPunto.addEventListener("change", () => void pintar());
selAlt.addEventListener("change", () => void pintar(Number(selAlt.value)));
void iniciar();
