/**
 * Funciones puras que devuelven HTML/SVG como texto a partir de los datos del Worker.
 * Los textos que vienen de la API se escapan siempre con esc().
 * Las clases de Tailwind están escritas completas (no se construyen) para que el escáner las detecte.
 */
import type { AludesZona, BoletinAludes, Icono, PuntoDetalle, RangoAltitud, Seccion } from "../../worker/types";
import { cielo, peor } from "../../worker/cielo";

/* ---------- Utilidades ---------- */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c]);
const num = (v: number): string => Math.round(v).toLocaleString("es-ES");
const cl = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const SEM = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const etiqueta = (fecha: string): string => {
  const d = new Date(`${fecha}T12:00:00Z`);
  return `${SEM[d.getUTCDay()]} ${d.getUTCDate()}`;
};
const hora = (h: string): number => Number(h.slice(11, 13));
const suma = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
const rumbo = (grados: number): string => RUMBOS[Math.round((((grados % 360) + 360) % 360) / 22.5) % 16];

function porDia(d: PuntoDetalle): { fecha: string; idx: number[] }[] {
  const m = new Map<string, number[]>();
  d.horas.forEach((h, i) => m.set(h.slice(0, 10), [...(m.get(h.slice(0, 10)) ?? []), i]));
  return [...m].map(([fecha, idx]) => ({ fecha, idx }));
}

function rellenar(a: (number | null)[]): number[] {
  let ult = a.find((v) => v !== null) ?? 0;
  return a.map((v) => { if (v !== null) ult = v; return ult; });
}

const CARD = "rounded-2xl border border-primary-200 dark:border-primary-700 bg-white dark:bg-primary-900 p-5 shadow-lg";
const MUTED = "text-primary-600 dark:text-primary-300";
const STRONG = "text-primary-900 dark:text-primary-50";
const LINK = "font-medium text-highlight-600 dark:text-highlight-400 hover:underline";

/* ---------- Iconos y colores ---------- */

const ETIQUETA_ICONO: Record<Icono, string> = {
  sun: "Despejado", partly: "Nubes y claros", cloud: "Nuboso", fog: "Niebla", rain: "Lluvia", snow: "Nieve", storm: "Tormenta",
};

export function icono(k: Icono, s = 28): string {
  const rayos = Array.from({ length: 8 }, (_, j) => (j * Math.PI) / 4).map(
    (a) => `<line x1="${(16 + 8 * Math.cos(a)).toFixed(1)}" y1="${(16 + 8 * Math.sin(a)).toFixed(1)}" x2="${(16 + 11 * Math.cos(a)).toFixed(1)}" y2="${(16 + 11 * Math.sin(a)).toFixed(1)}" stroke="#d99a00" stroke-width="2" stroke-linecap="round"/>`,
  ).join("");
  const sol = `<circle cx="16" cy="16" r="5" fill="#f2b01e"/>${rayos}`;
  const nube = '<g fill="#7d8c97"><circle cx="12" cy="19" r="5"/><circle cx="19" cy="16" r="6.5"/><circle cx="24" cy="20" r="4"/><rect x="12" y="19" width="12" height="5"/></g>';
  const alta = `<g transform="translate(0,-4)">${nube}</g>`;
  const gotas = [12, 18, 24].map((x) => `<line x1="${x}" y1="25" x2="${x - 2}" y2="29" stroke="#2f6fe4" stroke-width="2" stroke-linecap="round"/>`).join("");
  const copos = [[12, 26], [18, 28], [24, 26]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#4a86d8"/>`).join("");
  const cuerpo: Record<Icono, string> = {
    sun: sol,
    partly: `<g transform="translate(-3,-4) scale(.8)">${sol}</g><g transform="translate(2,2) scale(.85)">${nube}</g>`,
    cloud: nube,
    fog: `<g transform="translate(0,-4)">${nube}</g>` + [25, 28].map((y) => `<line x1="8" y1="${y}" x2="26" y2="${y}" stroke="#7d8c97" stroke-width="2" stroke-linecap="round"/>`).join(""),
    rain: alta + gotas,
    snow: alta + copos,
    storm: alta + '<polygon points="17,22 13,28 16,28 14,32 20,25 17,25" fill="#f2b01e"/>',
  };
  return `<svg width="${s}" height="${s}" viewBox="0 0 32 32" role="img" aria-label="${ETIQUETA_ICONO[k]}">${cuerpo[k]}</svg>`;
}

const PARADAS: [number, [number, number, number]][] = [
  [-20, [43, 75, 168]], [-10, [92, 143, 224]], [-2, [188, 216, 245]], [0, [238, 243, 247]],
  [2, [253, 227, 184]], [8, [246, 164, 90]], [16, [226, 96, 58]],
];
/** Escala de temperatura azul → blanco → naranja con color de texto legible. */
export function colorTemp(t: number): { bg: string; fg: string } {
  const v = cl(t, -20, 16);
  let c: number[] = PARADAS[0][1];
  for (let i = 0; i < PARADAS.length - 1; i++) {
    const [a, ca] = PARADAS[i]; const [b, cb] = PARADAS[i + 1];
    if (v <= b) { const f = (v - a) / (b - a); c = ca.map((x, j) => Math.round(x + (cb[j] - x) * f)); break; }
  }
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return { bg: `rgb(${c[0]},${c[1]},${c[2]})`, fg: lum < 110 ? "#ffffff" : "#14201c" };
}
const fondoViento = (v: number): string => (v <= 15 ? "#eef2ef" : v <= 30 ? "#f8e6b8" : v <= 45 ? "#f2b78a" : "#e58a7a");
const flecha = (dir: number, s = 12): string =>
  `<svg width="${s}" height="${s}" viewBox="-6 -6 12 12" aria-hidden="true"><g transform="rotate(${dir + 180})"><path d="M0,-5 L3.5,4 L0,2 L-3.5,4Z" fill="#14201c"/></g></svg>`;

/* ---------- Resumen de 7 días ---------- */

export function resumen(d: PuntoDetalle, k: number): string {
  const nv = d.niveles[k];
  const tarjetas = porDia(d).map(({ fecha, idx }) => {
    const t = idx.map((i) => nv.temp[i]).filter((x): x is number => x !== null);
    const diurnos = idx.filter((i) => hora(d.horas[i]) >= 6 && hora(d.horas[i]) <= 18);
    const c = cielo(peor((diurnos.length ? diurnos : idx).map((i) => nv.cielo[i])) ?? 0);
    const nieve = suma(idx.map((i) => nv.nieve[i])); const mm = suma(idx.map((i) => nv.precip[i]));
    const fl = idx.map((i) => d.isocero[i]).filter((x): x is number => x !== null);
    const r50 = (v: number) => num(Math.round(v / 50) * 50);
    const prec = nieve >= 1 ? `${Math.round(nieve)} cm de nieve` : mm >= 1 ? `${Math.round(mm)} mm de lluvia` : "Sin precipitación";
    return `<li class="flex flex-col items-start gap-1 rounded-xl border border-primary-200 dark:border-primary-700 p-3">
      <span class="text-sm font-bold ${STRONG}">${etiqueta(fecha)}</span>${icono(c.icono, 40)}
      <span class="text-xl ${STRONG}">${t.length ? `<b>${Math.round(Math.max(...t))}°</b> / ${Math.round(Math.min(...t))}°` : "–"}</span>
      <span class="text-xs ${MUTED}">${prec}</span>
      ${fl.length ? `<span class="text-xs ${MUTED}">Isocero ${r50(Math.min(...fl))} a ${r50(Math.max(...fl))} m</span>` : ""}
    </li>`;
  });
  return `<ul class="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(138px,1fr))]">${tarjetas.join("")}</ul>`;
}

/* ---------- Meteograma ---------- */

const T_MUTED = "fill-primary-600 dark:fill-primary-300";
const T_STRONG = "fill-primary-900 dark:fill-primary-50";
const GRID = "stroke-primary-200 dark:stroke-primary-700";

export function meteograma(d: PuntoDetalle, k: number): string {
  const nv = d.niveles[k]; const N = d.horas.length;
  const x0 = 48, x1 = 1092, st = (x1 - x0) / N; const X = (i: number) => x0 + (i + 0.5) * st;
  const dias = porDia(d);
  const S: string[] = [];

  // Fondos y etiquetas de día
  dias.forEach(({ fecha, idx }, n) => {
    const xa = x0 + idx[0] * st, w = idx.length * st;
    S.push(`<rect x="${xa.toFixed(1)}" y="26" width="${w.toFixed(1)}" height="506" class="fill-primary-200 dark:fill-primary-700" fill-opacity="${n % 2 === 0 ? 0.3 : 0}"/>`);
    S.push(`<text x="${(xa + w / 2).toFixed(1)}" y="18" text-anchor="middle" font-size="12" font-weight="600" class="${T_STRONG}">${etiqueta(fecha)}</text>`);
  });

  // Temperatura
  const ts = rellenar(nv.temp);
  const ymin = Math.floor(Math.min(...ts) / 2) * 2 - 2, ymax = Math.ceil(Math.max(...ts) / 2) * 2 + 2;
  const ty0 = 34, th = 150, Yt = (v: number) => ty0 + (th * (ymax - v)) / (ymax - ymin);
  const z = cl(ymax / (ymax - ymin), 0, 1).toFixed(3);
  S.push(`<defs><linearGradient id="mg-t" gradientUnits="userSpaceOnUse" x1="0" y1="${ty0}" x2="0" y2="${ty0 + th}"><stop offset="${z}" stop-color="#d9531e"/><stop offset="${z}" stop-color="#2f6fe4"/></linearGradient>` +
    `<linearGradient id="mg-a" gradientUnits="userSpaceOnUse" x1="0" y1="${ty0}" x2="0" y2="${ty0 + th}"><stop offset="${z}" stop-color="#d9531e" stop-opacity=".18"/><stop offset="${z}" stop-color="#2f6fe4" stop-opacity=".18"/></linearGradient></defs>`);
  const paso = ymax - ymin > 28 ? 8 : 4;
  for (let v = Math.ceil(ymin / paso) * paso; v <= ymax; v += paso) {
    S.push(`<line x1="${x0}" y1="${Yt(v).toFixed(1)}" x2="${x1}" y2="${Yt(v).toFixed(1)}" class="${GRID}" stroke-width="1"/><text x="${x0 - 6}" y="${(Yt(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" class="${T_MUTED}">${v}°</text>`);
  }
  if (ymin < 0 && ymax > 0) S.push(`<line x1="${x0}" y1="${Yt(0).toFixed(1)}" x2="${x1}" y2="${Yt(0).toFixed(1)}" stroke="#2f6fe4" stroke-width="1.5" stroke-dasharray="5 4"/>`);
  const pts = ts.map((v, i) => `${X(i).toFixed(1)},${Yt(v).toFixed(1)}`).join(" ");
  S.push(`<polygon points="${X(0).toFixed(1)},${ty0 + th} ${pts} ${X(N - 1).toFixed(1)},${ty0 + th}" fill="url(#mg-a)"/><polyline points="${pts}" fill="none" stroke="url(#mg-t)" stroke-width="2.5" stroke-linejoin="round"/>`);
  dias.forEach(({ idx }) => {
    const imax = idx.reduce((a, b) => (ts[b] > ts[a] ? b : a)), imin = idx.reduce((a, b) => (ts[b] < ts[a] ? b : a));
    S.push(`<text x="${X(imax).toFixed(1)}" y="${(Yt(ts[imax]) - 8).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" class="${T_STRONG}">${Math.round(ts[imax])}°</text>`);
    S.push(`<text x="${X(imin).toFixed(1)}" y="${(Yt(ts[imin]) + 17).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" class="${T_STRONG}">${Math.round(ts[imin])}°</text>`);
  });
  S.push(`<text x="${x0 + 6}" y="${ty0 + 12}" font-size="11" font-weight="600" class="${T_MUTED}">Temperatura a ${num(nv.altitud)} m</text>`);

  // Precipitación (lluvia y agua equivalente de la nieve, en mm)
  const py0 = 212, ph = 64, base = py0 + ph;
  const pmax = Math.max(2, Math.ceil(Math.max(...nv.precip)));
  S.push(`<text x="${x0 + 6}" y="${py0 + 11}" font-size="11" font-weight="600" class="${T_MUTED}">Precipitación (mm cada ${d.intervaloHoras} h)</text>`);
  nv.precip.forEach((p, i) => {
    if (p <= 0) return;
    const lluvia = Math.min(p, nv.lluvia[i]), agua = Math.max(0, p - lluvia);
    const hr = (ph * lluvia) / pmax, hs = (ph * agua) / pmax, bw = st * 0.7, bx = X(i) - bw / 2;
    if (hr > 0) S.push(`<rect x="${bx.toFixed(1)}" y="${(base - hr).toFixed(1)}" width="${bw.toFixed(1)}" height="${hr.toFixed(1)}" fill="#2f6fe4"/>`);
    if (hs > 0) S.push(`<rect x="${bx.toFixed(1)}" y="${(base - hr - hs).toFixed(1)}" width="${bw.toFixed(1)}" height="${hs.toFixed(1)}" fill="#bcd9f7" stroke="#2f6fe4" stroke-width=".8"/>`);
  });
  S.push(`<line x1="${x0}" y1="${base}" x2="${x1}" y2="${base}" class="${GRID}"/><text x="${x0 - 6}" y="${base + 4}" text-anchor="end" font-size="11" class="${T_MUTED}">0</text><text x="${x0 - 6}" y="${py0 + 4}" text-anchor="end" font-size="11" class="${T_MUTED}">${pmax}</text>`);

  // Nubosidad por capas
  S.push(`<text x="${x0 + 6}" y="298" font-size="11" font-weight="600" class="${T_MUTED}">Nubosidad</text>`);
  ([["Alta", d.nubes.alta], ["Media", d.nubes.media], ["Baja", d.nubes.baja]] as const).forEach(([nombre, serie], r) => {
    const y = 304 + r * 18;
    S.push(`<text x="${x0 - 6}" y="${y + 11}" text-anchor="end" font-size="10" class="${T_MUTED}">${nombre}</text>`);
    serie.forEach((v, i) => S.push(`<rect x="${(X(i) - st / 2).toFixed(1)}" y="${y}" width="${(st + 0.4).toFixed(1)}" height="14" class="fill-primary-600 dark:fill-primary-300" fill-opacity="${(((v ?? 0) / 100) * 0.9 + 0.04).toFixed(2)}"/>`));
  });

  // Viento
  S.push(`<text x="${x0 + 6}" y="368" font-size="11" font-weight="600" class="${T_MUTED}">Viento (km/h; la flecha apunta hacia donde sopla)</text>`);
  nv.viento.vel.forEach((v, i) => {
    const dir = nv.viento.dir[i];
    if (i % 2 !== 0 || v === null || dir === null) return;
    const c = v <= 20 ? "#6b7a85" : v <= 40 ? "#c98a00" : "#d6402a";
    S.push(`<g transform="translate(${X(i).toFixed(1)},384) rotate(${dir + 180})"><path d="M0,-8 L5,6 L0,3 L-5,6Z" fill="${c}"/></g><text x="${X(i).toFixed(1)}" y="408" text-anchor="middle" font-size="10" class="${T_STRONG}">${Math.round(v)}</text>`);
  });

  // Isocero
  const fl = d.isocero.filter((x): x is number => x !== null);
  const flMin = Math.max(0, Math.floor((Math.min(...fl, nv.altitud) - 200) / 500) * 500);
  const flMax = Math.ceil((Math.max(...fl, nv.altitud) + 200) / 500) * 500;
  const fy0 = 436, fh = 92, Yf = (v: number) => fy0 + (fh * (flMax - v)) / (flMax - flMin);
  const pf = flMax - flMin > 3000 ? 1000 : 500;
  for (let v = flMin; v <= flMax; v += pf) {
    S.push(`<line x1="${x0}" y1="${Yf(v).toFixed(1)}" x2="${x1}" y2="${Yf(v).toFixed(1)}" class="${GRID}"/><text x="${x0 - 6}" y="${(Yf(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" class="${T_MUTED}">${num(v)}</text>`);
  }
  const fv = rellenar(d.isocero);
  const fp = fv.map((v, i) => `${X(i).toFixed(1)},${Yf(v).toFixed(1)}`).join(" ");
  S.push(`<polygon points="${X(0).toFixed(1)},${fy0 + fh} ${fp} ${X(N - 1).toFixed(1)},${fy0 + fh}" fill="#9db4c6" fill-opacity=".35"/><polyline points="${fp}" fill="none" stroke="#5f8db3" stroke-width="2.2" stroke-linejoin="round"/>`);
  S.push(`<line x1="${x0}" y1="${Yf(nv.altitud).toFixed(1)}" x2="${x1}" y2="${Yf(nv.altitud).toFixed(1)}" class="stroke-primary-900 dark:stroke-primary-50" stroke-width="1.2" stroke-dasharray="2 4"/><text x="${x1 - 4}" y="${(Yf(nv.altitud) - 5).toFixed(1)}" text-anchor="end" font-size="11" class="${T_STRONG}">Altitud seleccionada: ${num(nv.altitud)} m</text>`);
  S.push(`<text x="${x0 + 6}" y="${fy0 + 11}" font-size="11" font-weight="600" class="${T_MUTED}">Isocero de 0 °C (m)</text>`);

  const aria = `Meteograma de ${dias.length} días a ${num(nv.altitud)} m: temperatura, precipitación, nubosidad, viento e isocero`;
  const chip = (c: string, t: string, extra = "") => `<span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-sm" style="background:${c};${extra}"></i>${t}</span>`;
  return `<div class="overflow-x-auto"><svg viewBox="0 0 1100 540" class="block w-full min-w-[820px]" role="img" aria-label="${esc(aria)}">${S.join("")}</svg></div>
  <div class="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs ${MUTED}">${chip("#2f6fe4", "Lluvia")}${chip("#bcd9f7", "Nieve (agua equivalente)", "border:1px solid #2f6fe4")}${chip("#6b7a85", "Nubes: más oscuro, más cubierto")}</div>`;
}

/* ---------- Tabla por altitud y franja ---------- */

export function tabla(d: PuntoDetalle, k: number): string {
  const nv = d.niveles[k];
  const dias = porDia(d);
  const cols = dias.flatMap(({ idx }) => [9, 15, 21].map((h) => idx.find((i) => hora(d.horas[i]) === h) ?? null));
  const td = (inner: string, estilo = "") => `<td class="h-10 overflow-hidden border-b border-primary-200 dark:border-primary-700 text-center text-xs ${STRONG}"${estilo ? ` style="${estilo}"` : ""}>${inner}</td>`;
  const th = (txt: string, sub = "") => `<th scope="row" class="sticky left-0 z-10 w-[96px] min-w-[96px] border-b border-primary-200 dark:border-primary-700 bg-white dark:bg-primary-900 px-2 py-1.5 text-left text-xs font-semibold ${STRONG}">${txt}${sub ? `<span class="block text-[11px] font-normal ${MUTED}">${sub}</span>` : ""}</th>`;
  const fila = (cab: string, f: (j: number) => string) => `<tr>${cab}${cols.map((j) => (j === null ? td("–") : f(j))).join("")}</tr>`;
  const val = (v: number) => (v >= 0.1 ? v.toFixed(1) : "–");

  const cab1 = `<tr><th rowspan="2" scope="col" class="sticky left-0 z-10 w-[96px] min-w-[96px] bg-white dark:bg-primary-900 px-2 text-left text-xs font-semibold ${STRONG}">Franja</th>` +
    dias.map(({ fecha }) => { const s = d.sol?.find((x) => x.fecha === fecha); return `<th colspan="3" scope="colgroup" class="border-l-2 border-white dark:border-primary-900 bg-primary-200 dark:bg-primary-700 py-1.5 text-xs ${STRONG}">${etiqueta(fecha)}${s ? `<span class="block text-[11px] font-normal">Sol ${s.sale} a ${s.pone}</span>` : ""}</th>`; }).join("") + "</tr>";
  const cab2 = "<tr>" + dias.flatMap(() => ["Mañ.", "Tarde", "Noche"].map((s) => `<th scope="col" class="py-1 text-[11px] font-medium ${MUTED}">${s}</th>`)).join("") + "</tr>";

  const filas = [
    fila(th("Cielo"), (j) => { const c = cielo(nv.cielo[j]); return td(`<span class="inline-block" title="${esc(c.descripcion)}">${icono(c.icono, 24)}</span>`); }),
    fila(th("Viento", "km/h"), (j) => {
      const v = nv.viento.vel[j], dir = nv.viento.dir[j];
      return v === null ? td("–") : td(`<div class="flex flex-col items-center gap-px text-[11px]">${dir === null ? "" : flecha(dir)}<span>${Math.round(v)}</span>${dir === null ? "" : `<span class="text-[10px]">${rumbo(dir)}</span>`}</div>`, `background:${fondoViento(v)};color:#14201c`);
    }),
    fila(th("Nieve", `cm a ${num(nv.altitud)} m`), (j) => td(val(nv.nieve[j]))),
    fila(th("Lluvia", `mm a ${num(nv.altitud)} m`), (j) => td(val(nv.lluvia[j]))),
    fila(th("Sensación", "°C"), (j) => (nv.sensacion?.[j] == null ? td("–") : td(`${Math.round(nv.sensacion[j] as number)}°`))),
    fila(th("Humedad", "%"), (j) => (nv.humedad?.[j] == null ? td("–") : td(String(Math.round(nv.humedad[j] as number))))),
    fila(th("Espesor nieve", "cm (modelo)"), (j) => (nv.espesor?.[j] == null ? td("–") : td(num(nv.espesor[j] as number)))),
    `<tr><th scope="colgroup" colspan="${cols.length + 1}" class="px-2 pb-1 pt-3 text-left text-xs ${MUTED}">Temperatura por altitud (°C)</th></tr>`,
    ...d.niveles.map((n) => fila(th(`${num(n.altitud)} m`), (j) => {
      const t = n.temp[j];
      if (t === null) return td("–");
      const c = colorTemp(t);
      return td(`${Math.round(t)}°`, `background:${c.bg};color:${c.fg}`);
    })),
    fila(th("Isocero", "m"), (j) => td(d.isocero[j] === null ? "–" : num(d.isocero[j] as number))),
  ];
  return `<div class="overflow-x-auto"><table class="w-full min-w-[760px] table-fixed border-collapse"><thead>${cab1}${cab2}</thead><tbody>${filas.join("")}</tbody></table></div>`;
}

/* ---------- Nieve ---------- */

const DIA_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const franja = (h: number): string => (h < 6 ? "madrugada" : h < 12 ? "mañana" : h < 18 ? "tarde" : "noche");
const dd = (f: string): string => `${f.slice(8, 10)}/${f.slice(5, 7)}`;
const cm = (v: number): string => (v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".", ","));
const diasEntre = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const FMT_AHORA = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Inicio (hora local de Madrid) del intervalo de 3 h en curso, como "YYYY-MM-DDTHH:00". */
function slotActual(): string {
  const s = FMT_AHORA.format(new Date()).replace(/\s+/, "T");
  const h = Number(s.slice(11, 13));
  return `${s.slice(0, 11)}${String(h - (h % 3)).padStart(2, "0")}:00`;
}
function diaTxt(f: string, hoy: string): string {
  const n = diasEntre(hoy, f);
  return n === 0 ? "hoy" : n === 1 ? "mañana" : n === -1 ? "ayer" : `el ${DIA_LARGO[new Date(`${f}T12:00:00Z`).getUTCDay()]}`;
}
const cuando = (h: string, hoy: string): string => `${diaTxt(h.slice(0, 10), hoy)} por la ${franja(hora(h))}`;
const r50 = (v: number): string => num(Math.round(v / 50) * 50);

/** Resumen automático en frases a partir de los datos del modelo (no es un parte oficial). */
function textoPeriodo(d: PuntoDetalle, k: number, idx: number[], hoy: string): string {
  if (!idx.length) return "";
  const nv = d.niveles[k];
  const nieve = suma(idx.map((i) => nv.nieve[i])), lluvia = suma(idx.map((i) => nv.lluvia[i]));
  const iNieve = idx.reduce((a, b) => (nv.nieve[b] > nv.nieve[a] ? b : a));
  const partes: string[] = [];
  partes.push(
    nieve < 0.5 ? "Sin nevadas."
      : nieve < 5 ? `Nevadas débiles (${cm(nieve)} cm en total).`
      : nieve < 15 ? `Nevadas moderadas (${cm(nieve)} cm en total), más intensas ${cuando(d.horas[iNieve], hoy)}.`
      : `Nevada importante (${cm(nieve)} cm en total), con el máximo ${cuando(d.horas[iNieve], hoy)}.`,
  );
  if (lluvia >= 1) partes.push(`Lluvia (${Math.round(lluvia)} mm en total).`);
  const t = idx.filter((i) => nv.temp[i] !== null);
  if (t.length) {
    const T = (i: number) => nv.temp[i] as number;
    const iMax = t.reduce((a, b) => (T(b) > T(a) ? b : a)), iMin = t.reduce((a, b) => (T(b) < T(a) ? b : a));
    partes.push(`Máxima de ${Math.round(T(iMax))} °C ${cuando(d.horas[iMax], hoy)}; mínima de ${Math.round(T(iMin))} °C ${cuando(d.horas[iMin], hoy)}.`);
    if (T(iMax) > 0 && T(iMin) < 0) partes.push("Ciclos de hielo y deshielo.");
  }
  const r = idx.map((i) => ({ i, v: nv.viento.racha[i] ?? nv.viento.vel[i] })).filter((x): x is { i: number; v: number } => x.v !== null);
  if (r.length) {
    const m = r.reduce((a, b) => (b.v > a.v ? b : a));
    partes.push(m.v < 30 ? "Viento flojo." : m.v < 50 ? `Viento moderado (rachas de hasta ${Math.round(m.v)} km/h).` : `Viento fuerte (rachas de hasta ${Math.round(m.v)} km/h, ${cuando(d.horas[m.i], hoy)}).`);
  }
  const fl = idx.map((i) => d.isocero[i]).filter((x): x is number => x !== null);
  if (fl.length) partes.push(`Isocero entre ${r50(Math.min(...fl))} y ${r50(Math.max(...fl))} m.`);
  return partes.join(" ");
}

export function seccionNieve(d: PuntoDetalle, k: number): string {
  const nv = d.niveles[k];
  const pas = nv.pasado ?? { horas: [], nieve: [], espesor: [] };
  const slot = slotActual(), hoy = slot.slice(0, 10);
  const por = 24 / d.intervaloHoras; // intervalos por día
  const i0 = Math.max(0, d.horas.findIndex((h) => h >= slot));
  const prox = (n: number) => suma(nv.nieve.slice(i0, i0 + n * por));
  const ant = (n: number) => suma(pas.nieve.slice(-n * por));
  const esp = [...pas.espesor].reverse().find((v) => v !== null) ?? (nv.espesor ?? []).find((v) => v !== null) ?? null;

  let proxima = "Sin nieve prevista en 7 días";
  const jN = nv.nieve.findIndex((v, j) => j >= i0 && v >= 0.1);
  if (jN >= 0) {
    const f = d.horas[jN].slice(0, 10);
    proxima = `${cm(suma(nv.nieve.filter((_, j) => d.horas[j].startsWith(f))))} cm ${diaTxt(f, hoy)}`;
  }
  let ultima = "hace más de 7 días";
  let hU: string | null = null;
  for (let j = Math.min(i0, nv.nieve.length) - 1; j >= 0 && !hU; j--) if (nv.nieve[j] >= 0.1) hU = d.horas[j];
  for (let j = pas.nieve.length - 1; j >= 0 && !hU; j--) if (pas.nieve[j] >= 0.1) hU = pas.horas[j];
  if (hU) ultima = `${diaTxt(hU.slice(0, 10), hoy)} (${dd(hU.slice(0, 10))})`;

  // Gráfico: nevada diaria (barras) y espesor estimado (línea, eje derecho)
  const pasMap = new Map<string, { cm: number; esp: number | null }>();
  pas.horas.forEach((h, j) => {
    const f = h.slice(0, 10);
    if (f >= hoy) return;
    const e = pasMap.get(f) ?? { cm: 0, esp: null };
    e.cm += pas.nieve[j]; e.esp = pas.espesor[j] ?? e.esp; pasMap.set(f, e);
  });
  const dias = porDia(d);
  const barras = [
    ...[...pasMap].slice(-5).map(([fecha, v]) => ({ fecha, cm: v.cm, esp: v.esp, pasado: true })),
    ...dias.map(({ fecha, idx }) => {
      const j12 = idx.find((i) => hora(d.horas[i]) === 12);
      return { fecha, cm: suma(idx.map((i) => nv.nieve[i])), esp: j12 === undefined ? null : nv.espesor?.[j12] ?? null, pasado: false };
    }),
  ];
  const x0 = 48, x1 = 1052, y0 = 30, h = 150, yb = y0 + h, n = barras.length, w = (x1 - x0) / n;
  const cmax = Math.max(2, Math.ceil(Math.max(...barras.map((b) => b.cm))));
  const emax = Math.max(10, Math.ceil(Math.max(0, ...barras.map((b) => b.esp ?? 0)) / 10) * 10);
  const Y = (v: number) => yb - (h * v) / cmax, YE = (v: number) => yb - (h * v) / emax;
  const S: string[] = [];
  barras.forEach((b, i) => {
    const xc = x0 + (i + 0.5) * w, bw = w * 0.55, bh = (h * b.cm) / cmax;
    S.push(`<rect x="${(xc - w / 2).toFixed(1)}" y="${y0 - 14}" width="${w.toFixed(1)}" height="${h + 58}" class="fill-primary-200 dark:fill-primary-700" fill-opacity="${i % 2 === 0 ? 0.3 : 0}"/>`);
    if (b.cm > 0.05) S.push(`<rect x="${(xc - bw / 2).toFixed(1)}" y="${(yb - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${b.pasado ? "#cfd8df" : "#bcd9f7"}" stroke="${b.pasado ? "#7d8c97" : "#2f6fe4"}" stroke-width="1"/><text x="${xc.toFixed(1)}" y="${(yb - bh - 5).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" class="${T_STRONG}">${cm(b.cm)}</text>`);
    S.push(`<text x="${xc.toFixed(1)}" y="${yb + 18}" text-anchor="middle" font-size="11" class="${T_MUTED}">${etiqueta(b.fecha)}</text>`);
  });
  const iHoy = barras.findIndex((b) => !b.pasado);
  if (iHoy > 0) S.push(`<line x1="${x0 + iHoy * w}" y1="${y0 - 14}" x2="${x0 + iHoy * w}" y2="${yb + 28}" class="stroke-primary-600 dark:stroke-primary-300" stroke-dasharray="3 4"/><text x="${x0 + iHoy * w - 6}" y="${y0 - 3}" text-anchor="end" font-size="11" class="${T_MUTED}">Pasado</text><text x="${x0 + iHoy * w + 6}" y="${y0 - 3}" font-size="11" class="${T_MUTED}">Previsión</text>`);
  S.push(`<line x1="${x0}" y1="${yb}" x2="${x1}" y2="${yb}" class="${GRID}"/><text x="${x0 - 6}" y="${yb + 4}" text-anchor="end" font-size="11" class="${T_MUTED}">0</text><text x="${x0 - 6}" y="${y0 + 4}" text-anchor="end" font-size="11" class="${T_MUTED}">${cmax}</text>`);
  const pe = barras.flatMap((b, i) => (b.esp === null ? [] : [{ x: x0 + (i + 0.5) * w, y: YE(b.esp) }]));
  if (pe.length) {
    S.push(`<polyline points="${pe.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#5f8db3" stroke-width="2" stroke-dasharray="6 3"/>${pe.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="#5f8db3"/>`).join("")}`);
    S.push(`<text x="${x1 + 6}" y="${yb + 4}" font-size="11" class="${T_MUTED}">0</text><text x="${x1 + 6}" y="${y0 + 4}" font-size="11" class="${T_MUTED}">${emax}</text>`);
  }
  const aria = `Nevada diaria en cm a ${num(nv.altitud)} m: ${barras.filter((b) => b.pasado).length} días pasados y ${dias.length} previstos, con el espesor de nieve estimado`;
  const stat = (t: string, v: string) => `<div class="rounded-xl border border-primary-200 dark:border-primary-700 p-3"><div class="text-xs ${MUTED}">${t}</div><div class="mt-1 text-lg font-semibold ${STRONG}">${v}</div></div>`;
  const chip = (c: string, t: string, borde = "") => `<span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-sm" style="background:${c};${borde}"></i>${t}</span>`;
  const p1 = textoPeriodo(d, k, dias.slice(0, 3).flatMap((x) => x.idx).filter((i) => i >= i0), hoy);
  const p2 = textoPeriodo(d, k, dias.slice(3).flatMap((x) => x.idx), hoy);

  return `<div class="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
    ${stat(`Espesor de nieve a ${num(nv.altitud)} m`, esp === null ? "–" : `${num(esp)} cm`)}
    ${stat("Nieve en las últimas 24 / 48 / 72 h", `${cm(ant(1))} / ${cm(ant(2))} / ${cm(ant(3))} cm`)}
    ${stat("Nieve próximas 24 / 48 / 72 h", `${cm(prox(1))} / ${cm(prox(2))} / ${cm(prox(3))} cm`)}
    ${stat("Próxima nevada", esc(proxima))}
    ${stat("Última nevada", esc(ultima))}
  </div>
  <div class="mt-5 overflow-x-auto"><svg viewBox="0 0 1100 232" class="block w-full min-w-[820px]" role="img" aria-label="${esc(aria)}">${S.join("")}</svg></div>
  <div class="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs ${MUTED}">${chip("#cfd8df", "Nevada reciente (cm por día)", "border:1px solid #7d8c97")}${chip("#bcd9f7", "Nevada prevista (cm por día)", "border:1px solid #2f6fe4")}${chip("#5f8db3", "Espesor de nieve estimado (eje derecho, cm)")}</div>
  ${p1 || p2 ? `<div class="mt-5 space-y-2 text-sm ${STRONG}"><h3 class="font-semibold">Resumen automático</h3>${p1 ? `<p><b>Próximos 3 días.</b> ${esc(p1)}</p>` : ""}${p2 ? `<p><b>Días 4 a ${dias.length}.</b> ${esc(p2)}</p>` : ""}</div>` : ""}
  <p class="mt-4 text-xs ${MUTED}">Las nevadas y el espesor de nieve proceden de modelos meteorológicos, no de mediciones en el terreno: pueden diferir mucho de las condiciones reales, sobre todo por el viento y la orientación. El resumen es automático y no es un parte oficial.</p>`;
}

/* ---------- Aludes ---------- */

const FUENTE = "Centro de Aludes de Aragón (Protección Civil, Gobierno de Aragón)";
const COLOR_PELIGRO: Record<number, { bg: string; fg: string }> = {
  1: { bg: "#CCFF66", fg: "#14201c" }, 2: { bg: "#FFFF00", fg: "#14201c" }, 3: { bg: "#FF9900", fg: "#14201c" },
  4: { bg: "#FF0000", fg: "#14201c" }, 5: { bg: "repeating-linear-gradient(45deg,#ff0000 0 6px,#111 6px 12px)", fg: "#ffffff" },
};
const SECCIONES: [Seccion, string][] = [
  ["resumen", "Resumen"], ["actividad", "Actividad de aludes"], ["manto", "Estructura del manto nival"],
  ["tiempo", "Tiempo"], ["tendencia", "Tendencia"], ["consejos", "Recomendaciones"], ["otros", "Otros"],
];
const SECTORES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

const fmtFecha = (iso: string | null): string =>
  iso && Number.isFinite(Date.parse(iso)) ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(iso)) : "fecha desconocida";

const lim = (l: number | "treeline"): string => (l === "treeline" ? "el límite del bosque" : `${num(l)} m`);
export function rango(a: RangoAltitud): string {
  if (a.min !== undefined && a.max !== undefined) return `entre ${lim(a.min)} y ${lim(a.max)}`;
  if (a.min !== undefined) return `por encima de ${lim(a.min)}`;
  if (a.max !== undefined) return `por debajo de ${lim(a.max)}`;
  return "a todas las altitudes";
}

const chipPeligro = (n: number, nombre: string): string => {
  const c = COLOR_PELIGRO[n] ?? COLOR_PELIGRO[1];
  return `<span class="inline-flex min-w-[8.5rem] items-center justify-center rounded-md px-2.5 py-1 text-sm font-bold" style="background:${c.bg};color:${c.fg}">${n} ${esc(nombre)}</span>`;
};

function rosa(sel: string[]): string {
  if (!sel.length) return "";
  const cx = 50, cy = 50, R = 40, r0 = 15;
  const p = (rad: number, a: number) => `${(cx + rad * Math.sin((a * Math.PI) / 180)).toFixed(2)} ${(cy - rad * Math.cos((a * Math.PI) / 180)).toFixed(2)}`;
  const sect = SECTORES.map((s, i) => {
    const a1 = i * 45 - 22.5 + 1.5, a2 = i * 45 + 22.5 - 1.5, on = sel.includes(s);
    const d = `M${p(r0, a1)} L${p(R, a1)} A${R} ${R} 0 0 1 ${p(R, a2)} L${p(r0, a2)} A${r0} ${r0} 0 0 0 ${p(r0, a1)} Z`;
    return `<path d="${d}" ${on ? 'fill="#f97316" stroke="#c2410c" stroke-width="1"' : 'class="fill-primary-100 dark:fill-primary-800 stroke-primary-200 dark:stroke-primary-700" stroke-width="1"'}/>`;
  }).join("");
  const lbl = ([["N", 0], ["E", 90], ["S", 180], ["O", 270]] as [string, number][]).map(([l, a]) => {
    const [x, y] = p(47, a).split(" ");
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="700" class="fill-primary-700 dark:fill-primary-200">${l}</text>`;
  }).join("");
  return `<svg class="shrink-0" width="96" height="96" viewBox="-6 -6 112 112" role="img" aria-label="Orientaciones afectadas: ${esc(sel.join(", "))}">${sect}<circle cx="50" cy="50" r="${r0 - 3}" class="fill-primary-50 dark:fill-primary-900 stroke-primary-200 dark:stroke-primary-700" stroke-width="1"/>${lbl}</svg>`;
}

function boletin(b: BoletinAludes): string {
  const peligros = b.peligro.map((p) =>
    `<li class="flex flex-wrap items-center gap-2">${chipPeligro(p.nivel, p.nombre)}<span class="text-sm ${STRONG}">${esc(rango(p.altitud))}${p.periodo === "manana" ? " (por la mañana)" : p.periodo === "tarde" ? " (por la tarde)" : ""}</span></li>`).join("");
  const problemas = b.problemas.map((p) =>
    `<li class="flex items-start gap-3 rounded-xl border border-primary-200 dark:border-primary-700 p-3">${rosa(p.orientaciones)}
      <div class="text-sm ${STRONG}"><b>${esc(p.nombre)}</b><div class="${MUTED}">${esc(rango(p.altitud))}${p.orientaciones.length ? `; orientaciones ${esc(p.orientaciones.join(", "))}` : ""}</div>
      <div class="${MUTED}">${[p.frecuencia && `Frecuencia: ${esc(p.frecuencia)}`, p.tamano && `Tamaño: ${esc(p.tamano)}`, p.estabilidad && `Estabilidad: ${esc(p.estabilidad)}`].filter(Boolean).join(". ")}</div>
      ${p.comentario ? `<p class="mt-1">${esc(p.comentario)}</p>` : ""}</div></li>`).join("");
  const textos = SECCIONES.flatMap(([clave, titulo]) => {
    const t = b.textos[clave];
    if (!t || (!t.resumen && !t.detalle)) return [];
    return [`<div><h4 class="text-sm font-semibold ${STRONG}">${titulo}</h4>${clave === "tendencia" && b.tendencia ? `<p class="text-sm font-medium ${STRONG}">${esc(b.tendencia)}</p>` : ""}${t.resumen ? `<p class="text-sm font-medium ${STRONG}">${esc(t.resumen)}</p>` : ""}${t.detalle ? `<p class="text-sm ${MUTED}">${esc(t.detalle)}</p>` : ""}</div>`];
  }).join("");
  const regiones = b.regiones.map((r) => esc(r.nombre || r.id)).filter(Boolean).join(", ");
  return `<article class="space-y-4">
    ${regiones ? `<h3 class="rounded-lg border-l-4 border-orange-500 bg-primary-100 dark:bg-primary-800 px-3 py-2 text-lg font-extrabold tracking-tight ${STRONG}">${regiones}</h3>` : ""}
    <p class="text-xs ${MUTED}">Publicado: ${fmtFecha(b.publicado)}. Válido: ${fmtFecha(b.validoDesde)} a ${fmtFecha(b.validoHasta)}.</p>
    ${peligros ? `<div><h4 class="mb-2 text-sm font-semibold ${STRONG}">Peligro de aludes</h4><ul class="space-y-2">${peligros}</ul></div>` : ""}
    ${problemas ? `<div><h4 class="mb-2 text-sm font-semibold ${STRONG}">Problemas de aludes</h4><ul class="grid gap-2 sm:grid-cols-2">${problemas}</ul></div>` : ""}
    ${textos ? `<div class="space-y-3">${textos}</div>` : ""}
  </article>`;
}

/** Devuelve "" si la campaña ha finalizado (no se muestra el bloque fuera de temporada). */
export function aludes(az: AludesZona | null): string {
  const pie = `<p class="mt-4 text-xs ${MUTED}">Fuente: <a class="${LINK}" href="https://aludes.aragon.es/" target="_blank" rel="noopener">${FUENTE}</a>. Esta información no sustituye la formación, la experiencia y el buen juicio. Consulta siempre el boletín oficial antes de salir.</p>`;
  const sinDatos = (txt: string) => `<section class="${CARD}"><h2 class="mb-2 text-lg font-semibold ${STRONG}">Boletín de aludes</h2><p class="text-sm ${MUTED}">${txt}</p>${pie}</section>`;
  if (!az || !az.habilitado) return sinDatos("Consulta el boletín oficial de aludes de Aragón.");
  if (az.estado === "finalizada") return "";
  if (!az.boletines.length || az.estado === "desconocido") return sinDatos("No se ha podido comprobar el estado del boletín de aludes en este momento.");
  const aviso = az.obsoleto ? `<p class="mb-3 rounded-lg border border-primary-200 dark:border-primary-700 p-3 text-sm font-medium ${STRONG}" role="alert">Este boletín puede estar desfasado: ha pasado su periodo de validez.</p>` : "";
  return `<section class="${CARD}"><div class="mb-3 flex flex-wrap items-center gap-3"><h2 class="text-lg font-semibold ${STRONG}">Boletín de aludes</h2>
    <span class="rounded-full border border-primary-200 dark:border-primary-700 px-2.5 py-0.5 text-xs font-bold ${STRONG}">Peligro máximo: ${az.peligroMax ?? "–"}</span></div>
    ${aviso}<div class="space-y-6 divide-y divide-primary-200 dark:divide-primary-700">${az.boletines.map((b) => `<div class="pt-6 first:pt-0">${boletin(b)}</div>`).join("")}</div>${pie}</section>`;
}
