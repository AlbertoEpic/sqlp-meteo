/**
 * Lógica de la página: selectores sincronizados con la URL (?zona=&punto=&alt=&dia=&paso=),
 * carga de datos desde el Worker y pintado con src/lib/*.ts.
 */
import type { AludesZona, DiaHorario, PuntoDetalle } from "../../worker/src/types";
import { aludes as pintarAludes, esc, meteograma, seccionNieve, tabla } from "../lib/render";
import { detalleDia, tiraDias } from "../lib/dia";

/** Vacío = mismo origen (producción). En local, define PUBLIC_METEO_API=https://meteo.soloquedalopeor.com en .env */
const API = (import.meta.env.PUBLIC_METEO_API as string | undefined) ?? "";
const HORAS_ANTIGUO = 12;

interface ZonaInfo {
  id: string; nombre: string; altaMontana: boolean; atribucion: string;
  puntos: { id: string; nombre: string }[];
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
async function get<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  const r = await fetch(API + ruta, opciones);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}
const hoyMadrid = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());

let zonas: ZonaInfo[] = [];
let actual: { zona: ZonaInfo; d: PuntoDetalle; k: number } | null = null;
let ultimoDia: DiaHorario | null = null;
let diaSel = "";
let paso: 1 | 3 = window.matchMedia("(min-width: 1024px)").matches ? 1 : 3;
let turno = 0, turnoDia = 0; // descartan respuestas de peticiones antiguas
const cachePunto = new Map<string, Promise<PuntoDetalle>>();
const cacheDia = new Map<string, Promise<DiaHorario>>();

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
  if (diaSel) p.set("dia", diaSel);
  p.set("paso", String(paso));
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
function cargarDia(zona: string, punto: string, fecha: string, alt: number): Promise<DiaHorario> {
  const k = `${zona}/${punto}/${fecha}/${alt}`;
  let p = cacheDia.get(k);
  if (!p) {
    p = get<DiaHorario>(`/api/meteo/dia?zona=${encodeURIComponent(zona)}&punto=${encodeURIComponent(punto)}&fecha=${fecha}&alt=${alt}`);
    p.catch(() => cacheDia.delete(k));
    cacheDia.set(k, p);
  }
  return p;
}

function estiloPaso() {
  for (const p of [1, 3] as const) {
    const b = el<HTMLButtonElement>(`paso-${p}`);
    b.setAttribute("aria-pressed", String(p === paso));
    b.className = `px-3 py-1.5 text-sm font-medium ${p === paso ? "bg-blue-700 text-white dark:bg-blue-300 dark:text-slate-950" : "bg-white text-slate-900 dark:bg-slate-800 dark:text-white"}`;
  }
}

function pintarTira() {
  if (!actual) return;
  el("slot-dias").innerHTML = tiraDias(actual.d, actual.k, diaSel, hoyMadrid());
}

function pintarDetalle() {
  const slot = el("slot-dia");
  if (ultimoDia && slot.clientWidth) slot.innerHTML = detalleDia(ultimoDia, paso, slot.clientWidth);
}

async function pintarDia() {
  if (!actual) return;
  const mi = ++turnoDia;
  const { zona, d, k } = actual;
  ultimoDia = null;
  el("slot-dia").innerHTML = '<p class="text-sm text-primary-600 dark:text-primary-300">Cargando detalle por horas…</p>';
  try {
    const dia = await cargarDia(zona.id, d.id, diaSel, d.niveles[k].altitud);
    if (mi !== turnoDia) return;
    ultimoDia = dia;
    pintarDetalle();
  } catch {
    if (mi === turnoDia) el("slot-dia").innerHTML = '<p class="text-sm font-semibold text-primary-900 dark:text-primary-50">No se ha podido cargar el detalle por horas de este día.</p>';
  }
}

async function pintar(altPedida?: number, diaPedido?: string) {
  const mi = ++turno;
  const zona = zonas.find((z) => z.id === selZona.value);
  if (!zona || !selPunto.value) return;
  ++turnoDia;
  ultimoDia = null;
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
    actual = { zona, d, k };

    const fechas = [...new Set(d.horas.map((h) => h.slice(0, 10)))];
    const hoy = hoyMadrid();
    diaSel = fechas.includes(diaPedido ?? diaSel) ? ((diaPedido ?? diaSel) as string) : fechas.includes(hoy) ? hoy : fechas[0];

    el("titulo-punto").textContent = `${d.nombre}, ${zona.nombre}`;
    pintarTira();
    el("slot-nieve").innerHTML = seccionNieve(d, k);
    el("slot-meteograma").innerHTML = meteograma(d, k);
    el("slot-tabla").innerHTML = tabla(d, k);
    el("slot-aludes").innerHTML = zona.altaMontana ? pintarAludes(az) : "";

    const horas = (Date.now() - Date.parse(d.actualizado)) / 3_600_000;
    el("pie").textContent = `${zona.atribucion} Actualizado: ${new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(d.actualizado))}.`;
    estado(horas > HORAS_ANTIGUO ? `Los datos son de hace ${Math.round(horas)} h y pueden no estar al día.` : "");
    url();
    void pintarDia();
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
    zonas = await get<ZonaInfo[]>("/api/meteo/zonas", { cache: "no-cache" });
    if (!zonas.length) throw new Error("sin zonas");
  } catch {
    estado("No se ha podido cargar la lista de zonas.", true);
    return;
  }
  const q = new URLSearchParams(location.search);
  if (q.get("paso") === "1" || q.get("paso") === "3") paso = Number(q.get("paso")) as 1 | 3;
  estiloPaso();
  elegirZona(q.get("zona") ?? "", q.get("punto") ?? undefined);
  await pintar(Number(q.get("alt")) || undefined, q.get("dia") ?? undefined);
}

selZona.addEventListener("change", () => { elegirZona(selZona.value); void pintar(); });
selPunto.addEventListener("change", () => void pintar());
selAlt.addEventListener("change", () => void pintar(Number(selAlt.value)));
el("slot-dias").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-fecha]");
  if (!b || !actual || !b.dataset.fecha) return;
  diaSel = b.dataset.fecha;
  pintarTira();
  url();
  void pintarDia();
});
for (const p of [1, 3] as const) {
  el(`paso-${p}`).addEventListener("click", () => {
    paso = p;
    estiloPaso();
    url();
    pintarDetalle();
  });
}
let anchoDetalle = 0;
new ResizeObserver(([entry]) => {
  const ancho = Math.floor(entry.contentRect.width);
  if (ancho !== anchoDetalle) {
    anchoDetalle = ancho;
    pintarDetalle();
  }
}).observe(el("slot-dia"));
void iniciar();
