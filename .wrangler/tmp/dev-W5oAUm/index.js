var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/openmeteo.ts
async function isoceroDiarioOpenMeteo(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=freezing_level_height&timezone=Europe%2FMadrid&forecast_days=7`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo: HTTP ${r.status}`);
  const data = await r.json();
  const times = data.hourly?.time ?? [];
  const vals = data.hourly?.freezing_level_height ?? [];
  const porDia = /* @__PURE__ */ new Map();
  times.forEach((t, i) => {
    const v = vals[i];
    if (typeof v !== "number") return;
    const dia = t.slice(0, 10);
    porDia.set(dia, [...porDia.get(dia) ?? [], v]);
  });
  const out = /* @__PURE__ */ new Map();
  for (const [dia, arr] of porDia) {
    const media = arr.reduce((a, b) => a + b, 0) / arr.length;
    out.set(dia, Math.round(media / 50) * 50);
  }
  return out;
}
__name(isoceroDiarioOpenMeteo, "isoceroDiarioOpenMeteo");

// worker/aemet.ts
var BASE = "https://opendata.aemet.es/opendata/api";
var ATRIBUCION = "Fuente: AEMET (Agencia Estatal de Meteorolog\xEDa)";
async function leerTexto(r) {
  const ct = r.headers.get("content-type") ?? "";
  const charset = /charset=([^;]+)/i.exec(ct)?.[1]?.trim().toLowerCase() ?? "utf-8";
  const buf = await r.arrayBuffer();
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}
__name(leerTexto, "leerTexto");
async function aemetDatos(path, apiKey) {
  const r1 = await fetch(`${BASE}${path}`, { headers: { api_key: apiKey, accept: "application/json" } });
  if (!r1.ok) throw new Error(`AEMET ${path}: HTTP ${r1.status}`);
  const meta = JSON.parse(await leerTexto(r1));
  if (meta.estado !== 200 || !meta.datos) {
    throw new Error(`AEMET ${path}: estado ${meta.estado} ${meta.descripcion ?? ""}`);
  }
  const r2 = await fetch(meta.datos);
  if (!r2.ok) throw new Error(`AEMET datos de ${path}: HTTP ${r2.status}`);
  return JSON.parse(await leerTexto(r2));
}
__name(aemetDatos, "aemetDatos");
var num = /* @__PURE__ */ __name((v) => v === "" || v === null || v === void 0 || !Number.isFinite(Number(v)) ? null : Number(v), "num");
var numeros = /* @__PURE__ */ __name((fr) => (fr ?? []).map((f) => num(f.value)).filter((n) => n !== null), "numeros");
function diaDesdeAemet(d) {
  const probs = numeros(d.probPrecipitacion);
  const cotas = numeros(d.cotaNieve);
  const cielos = d.estadoCielo ?? [];
  const cielo = cielos.find((f) => f.periodo === "00-24" && f.value) ?? cielos.find((f) => f.value) ?? null;
  return {
    fecha: d.fecha.slice(0, 10),
    tMax: num(d.temperatura?.maxima),
    tMin: num(d.temperatura?.minima),
    cielo: cielo ? { codigo: cielo.value, descripcion: cielo.descripcion ?? "" } : null,
    probPrecipitacion: probs.length ? Math.max(...probs) : null,
    cotaNieve: cotas.length ? Math.max(...cotas) : null,
    isocero: null
  };
}
__name(diaDesdeAemet, "diaDesdeAemet");
var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
async function estadoAludes(paginaUrl, boletinUrl) {
  const base = { estado: "desconocido", elaborado: null, obsoleto: false, boletinUrl, fuente: "AEMET" };
  try {
    const r = await fetch(paginaUrl);
    if (!r.ok) return base;
    const texto = await leerTexto(r);
    const m = /Elaborado el d[ií]a\s+(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/i.exec(texto);
    let elaborado = null;
    if (m) {
      const mes = MESES.indexOf(m[2].toLowerCase());
      if (mes >= 0) {
        elaborado = `${m[3]}-${String(mes + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      }
    }
    const finalizada = /se da por finalizada la campa/i.test(texto);
    const horas = elaborado ? (Date.now() - Date.parse(elaborado)) / 36e5 : null;
    if (finalizada) return { ...base, estado: "finalizada", elaborado };
    if (elaborado) return { ...base, estado: "activa", elaborado, obsoleto: horas !== null && horas > 48 };
    return base;
  } catch {
    return base;
  }
}
__name(estadoAludes, "estadoAludes");
async function cargarZonaAemet(zona, apiKey) {
  const puntos = [];
  for (const p of zona.puntos) {
    if (!p.municipioId) {
      console.warn(`[${zona.id}] punto "${p.id}" sin municipioId: omitido`);
      continue;
    }
    const resp = await aemetDatos(
      `/prediccion/especifica/municipio/diaria/${p.municipioId}`,
      apiKey
    );
    const dias = resp[0].prediccion.dia.map(diaDesdeAemet);
    if (zona.isoceroFallback) {
      try {
        const iso = await isoceroDiarioOpenMeteo(p.lat, p.lon);
        for (const d of dias) {
          const metros = iso.get(d.fecha);
          if (metros !== void 0) d.isocero = { metros, fuente: "open-meteo" };
        }
      } catch (e) {
        console.warn(`[${zona.id}] isocero no disponible para ${p.id}:`, e);
      }
    }
    puntos.push({ id: p.id, nombre: p.nombre, dias });
  }
  if (puntos.length === 0) throw new Error(`[${zona.id}] ning\xFAn punto v\xE1lido`);
  const aludes = zona.aludes ? await estadoAludes(zona.aludes.paginaUrl, zona.aludes.boletinUrl) : null;
  return {
    zona: zona.id,
    nombre: zona.nombre,
    altaMontana: zona.altaMontana,
    actualizado: (/* @__PURE__ */ new Date()).toISOString(),
    puntos,
    aludes,
    atribucion: ATRIBUCION
  };
}
__name(cargarZonaAemet, "cargarZonaAemet");

// worker/zonas.ts
var ZONAS = [
  {
    id: "pirineo-oscense",
    nombre: "Pirineo oscense",
    proveedor: "aemet",
    altaMontana: true,
    isoceroFallback: true,
    puntos: [
      { id: "benasque", nombre: "Benasque", municipioId: "22048", lat: 42.604, lon: 0.523 },
      { id: "jaca", nombre: "Jaca", municipioId: "22137", lat: 42.571, lon: -0.549 },
      { id: "ainsa", nombre: "A\xEDnsa", municipioId: "22010", lat: 42.431, lon: -0.149 },
      { id: "arcaros", nombre: "Arcar\xF3s", municipioId: "22029", lat: 42.655, lon: -0.298 },
      { id: "biescas", nombre: "Biescas", municipioId: "22065", lat: 42.661, lon: -0.312 },
      { id: "bielsa", nombre: "Bielsa", municipioId: "22068", lat: 42.566, lon: 0.412 },
      { id: "broto", nombre: "Broto", municipioId: "22089", lat: 42.521, lon: -0.345 },
      { id: "burgui", nombre: "Burgui", municipioId: "22098", lat: 42.822, lon: -0.741 },
      { id: "camp", nombre: "Camp", municipioId: "22106", lat: 42.743, lon: 0.251 },
      { id: "fanlo", nombre: "Fanlo", municipioId: "22118", lat: 42.464, lon: -0.194 },
      { id: "gista\xEDn", nombre: "Gista\xEDn", municipioId: "22133", lat: 42.69, lon: -0.389 },
      { id: "panticosa", nombre: "Panticosa", municipioId: "22221", lat: 42.717, lon: -0.277 },
      { id: "plan", nombre: "Pla", municipioId: "22234", lat: 42.439, lon: 0.27 },
      { id: "puertolas", nombre: "Pu\xE9rtolas", municipioId: "22244", lat: 42.342, lon: 0.138 },
      { id: "sallent", nombre: "Sallent de G\xE1llego", municipioId: "22267", lat: 42.767, lon: -0.306 },
      { id: "satue", nombre: "Satu\xE9", municipioId: "22274", lat: 42.717, lon: -0.489 },
      { id: "torla", nombre: "Torla", municipioId: "22295", lat: 42.6, lon: -0.479 },
      { id: "tramacastilla", nombre: "Tramacastilla de Tena", municipioId: "22299", lat: 42.722, lon: -0.367 },
      { id: "unchastegui", nombre: "Unchastegui", municipioId: "22308", lat: 42.906, lon: -0.608 },
      { id: "useros", nombre: "Useros", municipioId: "22310", lat: 42.874, lon: -0.823 },
      { id: "valcarlos", nombre: "Valcarlos", municipioId: "22318", lat: 42.95, lon: -1.283 },
      { id: "yebra", nombre: "Y\xE9bra de Basa", municipioId: "22326", lat: 42.717, lon: -0.541 }
    ],
    aludes: {
      paginaUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana?p=arn1&w=1",
      boletinUrl: "https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes"
    }
  }
];

// worker/index.ts
var kvKey = /* @__PURE__ */ __name((zona) => `zona:${zona}`, "kvKey");
async function refrescar(env) {
  for (const z of ZONAS) {
    try {
      const datos = await cargarZonaAemet(z, env.AEMET_API_KEY);
      await env.METEO.put(kvKey(z.id), JSON.stringify(datos));
    } catch (e) {
      console.error(`Fallo al refrescar ${z.id}:`, e);
    }
  }
}
__name(refrescar, "refrescar");
function cors(req, env) {
  const origin = req.headers.get("origin") ?? "";
  const permitidos = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  return permitidos.includes(origin) ? { "access-control-allow-origin": origin, vary: "origin" } : { vary: "origin" };
}
__name(cors, "cors");
function json(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra }
  });
}
__name(json, "json");
var worker_default = {
  async scheduled(_ctrl, env, ctx) {
    ctx.waitUntil(refrescar(env));
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const c = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...c, "access-control-allow-methods": "GET" } });
    if (url.pathname === "/api/meteo/zonas") {
      return json(
        ZONAS.map((z) => ({ id: z.id, nombre: z.nombre, altaMontana: z.altaMontana })),
        200,
        { ...c, "cache-control": "public, max-age=3600" }
      );
    }
    if (url.pathname === "/api/meteo") {
      const zona = url.searchParams.get("zona") ?? "";
      if (!ZONAS.some((z) => z.id === zona)) return json({ error: "zona desconocida" }, 404, c);
      const datos = await env.METEO.get(kvKey(zona));
      if (!datos) return json({ error: "sin datos todav\xEDa" }, 503, c);
      return new Response(datos, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600", ...c }
      });
    }
    if (url.pathname === "/api/refresh" && req.method === "POST") {
      if (!env.REFRESH_TOKEN || req.headers.get("x-refresh-token") !== env.REFRESH_TOKEN) {
        return json({ error: "no autorizado" }, 401);
      }
      ctx.waitUntil(refrescar(env));
      return json({ ok: true }, 202);
    }
    return json({ error: "no encontrado" }, 404, c);
  }
};

// node_modules/.pnpm/wrangler@4.171.0_@cloudflare+workers-types@4.20260702.1/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/.pnpm/wrangler@4.171.0_@cloudflare+workers-types@4.20260702.1/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-FvlTAX/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/.pnpm/wrangler@4.171.0_@cloudflare+workers-types@4.20260702.1/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-FvlTAX/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
