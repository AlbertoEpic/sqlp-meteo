import { cargarZonaAemet } from "./aemet";
import { ZONAS } from "./zonas";
import type { ZonaPrevision } from "./types";

export interface Env {
  METEO: KVNamespace;
  AEMET_API_KEY: string;
  ALLOWED_ORIGINS: string;
  REFRESH_TOKEN?: string;
}

const kvKey = (zona: string) => `zona:${zona}`;

/** Si una zona falla se conserva el último dato bueno: `actualizado` permite a la UI marcarlo como antiguo. */
async function refrescar(env: Env): Promise<void> {
  for (const z of ZONAS) {
    try {
      const datos: ZonaPrevision = await cargarZonaAemet(z, env.AEMET_API_KEY);
      await env.METEO.put(kvKey(z.id), JSON.stringify(datos));
    } catch (e) {
      console.error(`Fallo al refrescar ${z.id}:`, e);
    }
  }
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const permitidos = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  return permitidos.includes(origin)
    ? { "access-control-allow-origin": origin, vary: "origin" }
    : { vary: "origin" };
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });
}

export default {
  async scheduled(_ctrl: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(refrescar(env));
  },

  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const c = cors(req, env);

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...c, "access-control-allow-methods": "GET" } });

    if (url.pathname === "/api/meteo/zonas") {
      return json(
        ZONAS.map((z) => ({ id: z.id, nombre: z.nombre, altaMontana: z.altaMontana })),
        200,
        { ...c, "cache-control": "public, max-age=3600" },
      );
    }

    if (url.pathname === "/api/meteo") {
      const zona = url.searchParams.get("zona") ?? "";
      if (!ZONAS.some((z) => z.id === zona)) return json({ error: "zona desconocida" }, 404, c);
      const datos = await env.METEO.get(kvKey(zona));
      if (!datos) return json({ error: "sin datos todavía" }, 503, c);
      return new Response(datos, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600", ...c },
      });
    }

    // Refresco manual (solo si defines el secreto REFRESH_TOKEN): útil tras el primer despliegue.
    if (url.pathname === "/api/refresh" && req.method === "POST") {
      if (!env.REFRESH_TOKEN || req.headers.get("x-refresh-token") !== env.REFRESH_TOKEN) {
        return json({ error: "no autorizado" }, 401);
      }
      ctx.waitUntil(refrescar(env));
      return json({ ok: true }, 202);
    }

    return json({ error: "no encontrado" }, 404, c);
  },
};
