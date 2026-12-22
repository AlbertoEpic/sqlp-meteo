/**
 * Primera pantalla: tira para elegir el día y detalle de ese día por horas (1 h o 3 h).
 * Layout inspirado en el de Meteoblue; iconos Meteocons (ver iconos.ts). Funciones puras: devuelven HTML/SVG como texto.
 */
import type { DiaHorario, PuntoDetalle } from "../../worker/src/types";
import { cielo, peor } from "../../worker/src/cielo";
import { MUTED, STRONG, colorTemp, esc, etiqueta, num, rumbo } from "./render";
import { esDia, iconoCodigo, urlIcono } from "./iconos";

const SEM_CORTO = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const SEM_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const dd = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const suma = (a: number[]) => a.reduce((x, y) => x + y, 0);
const nn = (a: (number | null)[]): number[] => a.filter((x): x is number => x !== null);
const cm = (v: number) => (v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".", ","));

const GOTA = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c3.5 4.3 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 2.5-6.3 6-10.6Z"/></svg>';
const COPO = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/></svg>';
const SOL =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>';
const flechaTxt = (dir: number, s = 14) =>
  `<svg width="${s}" height="${s}" viewBox="-6 -6 12 12" aria-hidden="true"><g transform="rotate(${dir + 180})"><path d="M0,-5 L3.5,4 L0,2 L-3.5,4Z" fill="currentColor"/></g></svg>`;

/* ---------- Tira de días ---------- */

const chipTemp = (t: number | null) => {
  if (t === null) return `<span class="text-sm ${MUTED}">–</span>`;
  const c = colorTemp(t);
  return `<span class="rounded-md px-2 py-0.5 text-sm font-bold" style="background:${c.bg};color:${c.fg}">${t} °C</span>`;
};

export function tiraDias(d: PuntoDetalle, k: number, sel: string, hoy: string): string {
  const nv = d.niveles[k];
  const grupos = new Map<string, number[]>();
  d.horas.forEach((h, i) => grupos.set(h.slice(0, 10), [...(grupos.get(h.slice(0, 10)) ?? []), i]));

  const botones = [...grupos].map(([fecha, idx]) => {
    const n = diasEntre(hoy, fecha);
    const sol = d.sol?.find((x) => x.fecha === fecha) ?? null;
    const dia = idx.filter((i) => esDia(d.horas[i], sol)), noche = idx.filter((i) => !esDia(d.horas[i], sol));
    const cDia = peor((dia.length ? dia : idx).map((i) => nv.cielo[i])) ?? 0;
    const cNoche = peor((noche.length ? noche : idx).map((i) => nv.cielo[i])) ?? 0;
    const t = nn(idx.map((i) => nv.temp[i]));
    const v = nn(idx.map((i) => nv.viento.vel[i]));
    const iV = idx.reduce((a, b) => ((nv.viento.vel[b] ?? -1) > (nv.viento.vel[a] ?? -1) ? b : a));
    const dir = nv.viento.dir[iV];
    const mm = suma(idx.map((i) => nv.precip[i])), nieve = suma(idx.map((i) => nv.nieve[i]));
    const prec = nieve >= 0.5 ? `${COPO}${cm(nieve)} cm` : `${GOTA}${mm >= 0.1 ? cm(mm) : "0"} mm`;
    const horasSol = d.dias.find((x) => x.fecha === fecha)?.horasSol ?? null;
    const activo = fecha === sel;
    const clase = activo
      ? "border-2 border-primary-900 dark:border-primary-50 bg-primary-50 dark:bg-primary-700"
      : "border border-primary-200 dark:border-primary-700 bg-white dark:bg-primary-900 hover:bg-primary-50 dark:hover:bg-primary-700";
    return `<button type="button" data-fecha="${fecha}" aria-pressed="${activo}" aria-label="${SEM_LARGO[new Date(`${fecha}T12:00:00Z`).getUTCDay()]} ${dd(fecha)}" class="flex min-w-[118px] flex-1 flex-col items-center gap-1.5 rounded-xl p-2.5 text-center ${clase}">
      <span class="text-sm font-bold ${STRONG}">${SEM_CORTO[new Date(`${fecha}T12:00:00Z`).getUTCDay()]}</span>
      <span class="text-xs ${MUTED}">${n === 0 ? "Hoy" : n === 1 ? "Mañana" : dd(fecha)}</span>
      <span class="relative mt-1 flex h-[100px] w-full items-center justify-center rounded-lg" style="background:#8db4de">${iconoCodigo(cDia, true, 96)}
        <span class="absolute -bottom-2 right-1 flex h-12 w-12 items-center justify-center rounded-full" style="background:#1f3a54">${iconoCodigo(cNoche, false, 42)}</span></span>
      <span class="mt-2 flex flex-col items-center gap-1">${chipTemp(t.length ? Math.round(Math.max(...t)) : null)}${chipTemp(t.length ? Math.round(Math.min(...t)) : null)}</span>
      <span class="flex items-center gap-1 text-xs ${STRONG}">${dir === null ? "" : flechaTxt(dir)}${v.length ? Math.round(suma(v) / v.length) : "–"} km/h</span>
      <span class="flex items-center gap-1 text-xs ${STRONG}">${prec}</span>
      <span class="flex items-center gap-1 text-xs ${STRONG}">${SOL}${horasSol === null ? "–" : `${Math.round(horasSol)} h`}</span>
    </button>`;
  });
  return `<div role="group" aria-label="Elegir día" class="flex gap-2 overflow-x-auto pb-3 pt-1">${botones.join("")}</div>`;
}

/* ---------- Detalle de un día por horas ---------- */

const mezcla = (a: number[], b: number[], f: number) => a.map((x, i) => Math.round(x + (b[i] - x) * Math.max(0, Math.min(1, f))));
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const azul = (f: number) => ({ bg: rgb(mezcla([234, 242, 251], [96, 150, 214], f)), fg: "#14201c" });
const amarillo = (f: number) => ({ bg: rgb(mezcla([253, 250, 235], [246, 196, 60], f)), fg: "#14201c" });

function suave(p: [number, number][]): string {
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
const horaDec = (hhmm: string, def: number) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) + Number(m[2]) / 60 : def; };
const rellenar = (a: (number | null)[]): number[] => { let u = a.find((v) => v !== null) ?? 0; return a.map((v) => { if (v !== null) u = v; return u; }); };

function detalleTramo(dia: DiaHorario, paso: 1 | 3, inicio: number, n: number, ancho: number): string {
  const s = dia.serie;
  const cols = Array.from({ length: n }, (_, j) => ({ h: inicio + j * paso, idx: Array.from({ length: paso }, (_, q) => inicio + j * paso + q) }));
  const labW = 108, W = ancho - labW, colW = W / n;
  const ini = (a: (number | null)[]) => cols.map((c) => a[c.idx[0]]);
  const temp = ini(s.temp), sens = ini(s.sensacion), hum = ini(s.humedad), vel = ini(s.vel), dir = ini(s.dir), iso = ini(dia.isocero);
  const lluvia = cols.map((c) => suma(c.idx.map((i) => s.lluvia[i]))), nieve = cols.map((c) => suma(c.idx.map((i) => s.nieve[i])));
  const racha = cols.map((c) => { const v = nn(c.idx.map((i) => s.racha[i])); return v.length ? Math.max(...v) : null; });
  const cod = cols.map((c) => peor(c.idx.map((i) => s.cielo[i])) ?? 0);
  const sun = cols.map((c) => suma(nn(c.idx.map((i) => dia.soleado[i]))));
  const X = (t: number) => ((t - inicio) / paso) * colW;

  // Banda día/noche con crepúsculo, curva de temperatura coloreada e iconos
  const sale = horaDec(dia.sol?.sale ?? "", 8), pone = horaDec(dia.sol?.pone ?? "", 18);
  const off = (t: number) => Math.max(0, Math.min(1, X(t) / W)).toFixed(4);
  const NOCHE = "#1f3a54", DIA = "#8db4de", H = 200;
  const ts = rellenar(temp), tmin = Math.min(...ts), tmax = Math.max(...ts);
  const Yt = (t: number) => 160 - ((t - tmin) / Math.max(1, tmax - tmin)) * 70;
  const pts: [number, number][] = [[0, Yt(ts[0])], ...ts.map((t, j): [number, number] => [(j + 0.5) * colW, Yt(t)]), [W, Yt(ts[n - 1])]];
  const curva = suave(pts);
  const tamIcono = Math.min(paso === 1 ? 34 : 52, colW * 0.9);
  const colorStops = [`<stop offset="0" stop-color="${colorTemp(ts[0]).bg}"/>`, ...ts.map((t, j) => `<stop offset="${(((j + 0.5) / n)).toFixed(4)}" stop-color="${colorTemp(t).bg}"/>`), `<stop offset="1" stop-color="${colorTemp(ts[n - 1]).bg}"/>`].join("");
  const S: string[] = [
    `<defs><linearGradient id="dia-banda-${inicio}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="${NOCHE}"/><stop offset="${off(sale - 0.5)}" stop-color="${NOCHE}"/><stop offset="${off(sale + 0.5)}" stop-color="${DIA}"/><stop offset="${off(pone - 0.5)}" stop-color="${DIA}"/><stop offset="${off(pone + 0.5)}" stop-color="${NOCHE}"/><stop offset="1" stop-color="${NOCHE}"/></linearGradient>` +
      `<linearGradient id="dia-temp-${inicio}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0">${colorStops}</linearGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#dia-banda-${inicio})"/>`,
    `<path d="${curva} L${W},${H} L0,${H} Z" fill="url(#dia-temp-${inicio})" fill-opacity="0.95"/>`,
    `<path d="${curva}" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2"/>`,
  ];
  cols.forEach((c, j) => {
    const x = (j + 0.5) * colW, d_ = esDia(`${dia.fecha}T${String(c.h).padStart(2, "0")}:30`, dia.sol);
    S.push(`<image href="${urlIcono(cod[j], d_)}" x="${(x - tamIcono / 2).toFixed(1)}" y="8" width="${tamIcono}" height="${tamIcono}"><title>${esc(cielo(cod[j]).descripcion)}</title></image>`);
    if (temp[j] !== null) S.push(`<text x="${x.toFixed(1)}" y="${(Yt(ts[j]) + 22).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="${colorTemp(ts[j]).fg}">${Math.round(ts[j])}°</text>`);
  });
  const aria = `Tiempo y temperatura de ${String(inicio).padStart(2, "0")} a ${String(inicio + n * paso).padStart(2, "0")} h el ${SEM_LARGO[new Date(`${dia.fecha}T12:00:00Z`).getUTCDay()]} ${dd(dia.fecha)}: de ${Math.round(tmin)} a ${Math.round(tmax)} °C`;

  // Tablas alineadas con las columnas del gráfico
  const colgroup = `<colgroup><col style="width:${labW}px">${cols.map(() => "<col>").join("")}</colgroup>`;
  const tabla = (filas: string) => `<table class="w-full border-collapse" style="table-layout:fixed">${colgroup}<tbody>${filas}</tbody></table>`;
  const lab = (t: string, sub = "") => `<th scope="row" class="sticky left-0 z-10 border-b border-primary-200 dark:border-primary-700 bg-white dark:bg-primary-900 px-2 py-1 text-left text-xs font-semibold ${STRONG}">${t}${sub ? `<span class="block text-[11px] font-normal ${MUTED}">${sub}</span>` : ""}</th>`;
  const td = (inner: string, est = "") => `<td class="h-9 border-b border-primary-200 dark:border-primary-700 text-center text-xs ${STRONG}"${est ? ` style="${est}"` : ""}>${inner}</td>`;
  const fila = (cab: string, f: (j: number) => string) => `<tr>${cab}${cols.map((_, j) => f(j)).join("")}</tr>`;
  const valor = (v: number | null, f: (v: number) => string) => (v === null ? td("–") : f(v));

  const cabecera = tabla(`<tr><th class="sticky left-0 z-10 bg-white dark:bg-primary-900"></th>${cols.map((c) => `<th class="py-1 text-xs ${c.h % 3 === 0 ? `font-bold ${STRONG}` : `font-normal ${MUTED}`}">${String(c.h).padStart(2, "0")}</th>`).join("")}</tr>`);

  const maxP = Math.max(2, ...lluvia, ...nieve);
  const barras = (serie: number[], color: string, etq: string, sub: string) =>
    fila(lab(etq, sub), (j) => td(`<div class="flex h-14 flex-col items-center justify-end gap-0.5">${serie[j] >= 0.05 ? `<div style="height:${Math.max(2, (serie[j] / maxP) * 34).toFixed(0)}px;width:55%;background:${color}"></div><span class="text-[11px]">${serie[j] >= 10 ? Math.round(serie[j]) : serie[j].toFixed(1).replace(".", ",")}</span>` : ""}</div>`));
  const hayLluvia = suma(lluvia) >= 0.05, hayNieve = suma(nieve) >= 0.05;
  const precip = !hayLluvia && !hayNieve
    ? `<tr>${lab("Precipitación")}<td colspan="${n}" class="border-b border-primary-200 dark:border-primary-700 py-4 text-center text-sm ${MUTED}">No se esperan precipitaciones</td></tr>`
    : (hayLluvia ? barras(lluvia, "#2f6fe4", "Lluvia", "mm") : "") + (hayNieve ? barras(nieve, "#8fb8ea", "Nieve", "cm") : "");

  const filas = [
    precip,
    fila(lab("Sensación", "°C"), (j) => valor(sens[j], (v) => td(`${Math.round(v)}°`))),
    fila(lab("Humedad", "%"), (j) => valor(hum[j], (v) => { const c = azul(v / 100); return td(String(Math.round(v)), `background:${c.bg};color:${c.fg}`); })),
    fila(lab("Isocero", "m"), (j) => valor(iso[j], (v) => td(num(v)))),
    fila(lab("Viento", "dirección"), (j) => valor(dir[j], (v) => td(`<span class="inline-flex flex-col items-center leading-none">${flechaTxt(v, 16)}<span class="mt-0.5 text-[10px]">${rumbo(v)}</span></span>`))),
    fila(lab("Viento", "km/h"), (j) => valor(vel[j], (v) => { const c = azul(v / 50); return td(String(Math.round(v)), `background:${c.bg};color:${c.fg}`); })),
    fila(lab("Rachas", "km/h"), (j) => valor(racha[j], (v) => { const c = azul(v / 80); return td(String(Math.round(v)), `background:${c.bg};color:${c.fg}`); })),
    fila(lab("Sol", paso === 1 ? "min por hora" : "min por tramo"), (j) => { const c = amarillo(sun[j] / (60 * paso)); return td(sun[j] > 0 ? String(Math.round(sun[j])) : "–", `background:${c.bg};color:${c.fg}`); }),
  ].join("");

  return `<div>${cabecera}
    <div style="margin-left:${labW}px"><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" class="block" role="img" aria-label="${esc(aria)}">${S.join("")}</svg></div>
    ${tabla(filas)}</div>`;
}

export function detalleDia(dia: DiaHorario, paso: 1 | 3, ancho: number): string {
  const anchoDisponible = Math.max(152, Math.floor(ancho));
  const anchoTramo = paso === 1 ? Math.max(anchoDisponible, 108 + 24 * 34) : anchoDisponible;
  const maxColumnas = paso === 1 ? 24 : Math.max(1, Math.floor((anchoDisponible - 108) / 44));
  const numeroTramos = Math.ceil((24 / paso) / maxColumnas);
  const porTramo = Math.ceil((24 / paso) / numeroTramos);
  const tramos = Array.from({ length: numeroTramos }, (_, i) => {
    const columna = i * porTramo;
    return detalleTramo(dia, paso, columna * paso, Math.min(porTramo, 24 / paso - columna), anchoTramo);
  });
  const titulo = `${SEM_LARGO[new Date(`${dia.fecha}T12:00:00Z`).getUTCDay()]} ${dd(dia.fecha)}, ${paso === 1 ? "cada hora" : "cada 3 horas"}`;
  return `<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h3 class="text-base font-semibold capitalize ${STRONG}">${esc(titulo)}</h3>
    <p class="text-xs ${MUTED}">${dia.sol ? `Sol: sale a las ${esc(dia.sol.sale)} y se pone a las ${esc(dia.sol.pone)}. ` : ""}Altitud ${num(dia.altitud)} m.</p></div>
  ${paso === 1 ? `<div class="overflow-x-auto"><div style="width:${anchoTramo}px">${tramos.join("")}</div></div>` : `<div class="space-y-6">${tramos.join("")}</div>`}`;
}
