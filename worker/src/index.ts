import { cargarOpenMeteo, construirPunto } from "./openmeteo";
import { construirHorario, cortarDia } from "./horario";
import { cargarAludes, reevaluar, resumenAludes, sinDatosAludes } from "./aludes";
import { ALUDES_XML_POR_DEFECTO, ZONAS, type ZonaConfig } from "./zonas";
import type { AludesZona, PuntoDetalle, PuntoHorario, ZonaLigera } from "./types";

export interface Env {
  METEO: KVNamespace;
  ALLOWED_ORIGINS: string;
  /** "true" para publicar el boletín de aludes (autorización del Centro de Aludes obtenida; citar siempre la fuente). */
  ALUDES_ENABLED?: string;
  ALUDES_XML_URL?: string;
  REFRESH_TOKEN?: string;
}

const ATRIBUCION =
  "Previsión: modelos meteorológicos nacionales a través de Open-Meteo.com (CC BY 4.0). Aludes: Centro de Aludes de Aragón.";

const kPunto = (z: string, p: string) => `punto:${z}:${p}`;
const kHorario = (z: string, p: string) => `horario:${z}:${p}`;
const kZona = (z: string) => `zona:${z}`;
const kAludes = (z: string) => `aludes:${z}`;

async function refrescarAludes(env: Env, z: ZonaConfig): Promise<AludesZona | null> {
  if (!z.aludes) return null;
  const habilitado = env.ALUDES_ENABLED === "true";
  if (!habilitado) return sinDatosAludes(false);
  // Seguridad: sin regiones configuradas no se publica nada, para no mostrar por error el boletín de otra zona.
  if (!z.aludes.regionIds.length) {
    console.warn(`[${z.id}] aludes.regionIds vacío: no se publica boletín hasta indicar las regiones del Pirineo oscense`);
    return sinDatosAludes(true);
  }
  const prev = await env.METEO.get<AludesZona>(kAludes(z.id), "json");
  try {
    const nuevo = await cargarAludes(env.ALUDES_XML_URL ?? ALUDES_XML_POR_DEFECTO, z.aludes.regionIds);
    await env.METEO.put(kAludes(z.id), JSON.stringify(nuevo));
    return nuevo;
  } catch (e) {
    console.error(`Aludes de ${z.id}:`, e);
    return prev ? reevaluar(prev) : sinDatosAludes(true);
  }
}

/** Si un punto falla se conserva su último dato bueno; `actualizado` del conjunto es el más antiguo. */
async function refrescarZona(env: Env, z: ZonaConfig): Promise<void> {
  const detalles: PuntoDetalle[] = [];
  for (const p of z.puntos) {
    try {
      const { horarios, diario } = await cargarOpenMeteo(p);
      const ahora = new Date();
      const d = construirPunto(p, horarios, ahora, diario);
      await env.METEO.put(kPunto(z.id, p.id), JSON.stringify(d));
      await env.METEO.put(kHorario(z.id, p.id), JSON.stringify(construirHorario(p, horarios, ahora, diario)));
      detalles.push(d);
    } catch (e) {
      console.error(`Punto ${z.id}/${p.id}:`, e);
      const prev = await env.METEO.get<PuntoDetalle>(kPunto(z.id, p.id), "json");
      if (prev) detalles.push(prev);
    }
  }
  if (!detalles.length) throw new Error(`[${z.id}] sin ningún punto válido`);

  const aludes = await refrescarAludes(env, z);
  const ligera: ZonaLigera = {
    zona: z.id, nombre: z.nombre, altaMontana: z.altaMontana,
    actualizado: detalles.map((d) => d.actualizado).sort()[0],
    puntos: detalles.map((d) => ({ id: d.id, nombre: d.nombre, altitudRef: d.altitudRef, dias: d.dias })),
    aludes: aludes ? resumenAludes(aludes) : null,
    atribucion: ATRIBUCION,
  };
  await env.METEO.put(kZona(z.id), JSON.stringify(ligera));
}

async function refrescar(env: Env): Promise<void> {
  for (const z of ZONAS) {
    try { await refrescarZona(env, z); } catch (e) { console.error(`Fallo al refrescar ${z.id}:`, e); }
  }
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const ok = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).includes(origin);
  return ok ? { "access-control-allow-origin": origin, vary: "origin" } : { vary: "origin" };
}
const json = (body: unknown, status: number, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...h } });
const crudo = (datos: string, h: Record<string, string>) =>
  new Response(datos, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600", ...h } });

export default {
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(refrescar(env));
  },

  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const c = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...c, "access-control-allow-methods": "GET" } });

    const zona = url.searchParams.get("zona") ?? "";
    const cfg = ZONAS.find((z) => z.id === zona);

    switch (url.pathname) {
      case "/api/sqlp/posts": {
        try {
          const response = await fetch("https://www.soloquedalopeor.com/api/posts.json");
          if (!response.ok) throw new Error(`SQLP respondió con HTTP ${response.status}`);
          return new Response(response.body, {
            headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600", ...c },
          });
        } catch (error) {
          console.error("No se pudo cargar el índice de publicaciones SQLP:", error);
          return json({ error: "No se pudo cargar el índice de publicaciones" }, 502, c);
        }
      }
      case "/api/meteo/zonas":
        return json(
          ZONAS.map((z) => ({ id: z.id, nombre: z.nombre, altaMontana: z.altaMontana, atribucion: ATRIBUCION, puntos: z.puntos.map((p) => ({ id: p.id, nombre: p.nombre })) })),
          200, { ...c, "cache-control": "public, max-age=60" },
        );
      case "/api/meteo": { // ligera: resumen por punto + estado de aludes (la usa la isla)
        if (!cfg) return json({ error: "zona desconocida" }, 404, c);
        const d = await env.METEO.get(kZona(zona));
        return d ? crudo(d, c) : json({ error: "sin datos todavía" }, 503, c);
      }
      case "/api/meteo/punto": { // detalle completo para el meteograma y la tabla
        const punto = url.searchParams.get("punto") ?? "";
        if (!cfg?.puntos.some((p) => p.id === punto)) return json({ error: "punto desconocido" }, 404, c);
        const d = await env.METEO.get(kPunto(zona, punto));
        return d ? crudo(d, c) : json({ error: "sin datos todavía" }, 503, c);
      }
      case "/api/meteo/dia": { // un día en intervalos de 1 h a una altitud
        const punto = url.searchParams.get("punto") ?? "";
        const pc = cfg?.puntos.find((p) => p.id === punto);
        if (!cfg || !pc) return json({ error: "punto desconocido" }, 404, c);
        const fecha = url.searchParams.get("fecha") ?? "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return json({ error: "fecha no válida (YYYY-MM-DD)" }, 400, c);
        const raw = await env.METEO.get<PuntoHorario>(kHorario(zona, punto), "json");
        if (!raw) return json({ error: "sin datos todavía" }, 503, c);
        const dia = cortarDia(raw, fecha, Number(url.searchParams.get("alt")) || pc.altitudRef);
        return dia ? crudo(JSON.stringify(dia), c) : json({ error: "día o altitud no disponibles" }, 404, c);
      }
      case "/api/meteo/aludes": { // boletín completo (vacío si ALUDES_ENABLED no es "true")
        if (!cfg?.aludes) return json({ error: "esta zona no tiene boletín de aludes" }, 404, c);
        if (env.ALUDES_ENABLED !== "true") return json(sinDatosAludes(false), 200, c);
        const d = await env.METEO.get(kAludes(zona));
        return d ? crudo(JSON.stringify(reevaluar(JSON.parse(d) as AludesZona)), c) : json(sinDatosAludes(true), 200, c);
      }
      case "/api/refresh": // refresco manual (solo con REFRESH_TOKEN definido)
        if (req.method !== "POST" || !env.REFRESH_TOKEN || req.headers.get("x-refresh-token") !== env.REFRESH_TOKEN) {
          return json({ error: "no autorizado" }, 401);
        }
        ctx.waitUntil(refrescar(env));
        return json({ ok: true }, 202);
      default:
        return json({ error: "no encontrado" }, 404, c);
    }
  },
};
