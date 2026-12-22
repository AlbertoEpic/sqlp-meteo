import worker, { type Env } from "../src/index";

const originalFetch = globalThis.fetch;
const env = { ALLOWED_ORIGINS: "" } as Env;
const context = {} as ExecutionContext;
const request = new Request("https://meteo.soloquedalopeor.com/api/sqlp/posts");

try {
  globalThis.fetch = async (input) => {
    if (input !== "https://www.soloquedalopeor.com/api/posts.json") throw new Error("URL inesperada");
    return new Response('[{"title":"Ruta","url":"/posts/ruta"}]');
  };
  const response = await worker.fetch(request, env, context);
  if (response.status !== 200 || !(await response.text()).includes('"title":"Ruta"')) {
    throw new Error("No se devolvió el índice de publicaciones");
  }

  globalThis.fetch = async () => new Response(null, { status: 503 });
  const failed = await worker.fetch(request, env, context);
  if (failed.status !== 502 || !(await failed.text()).includes("No se pudo cargar")) {
    throw new Error("No se comunicó el error del índice de publicaciones");
  }
} finally {
  globalThis.fetch = originalFetch;
}

console.log("Índice de publicaciones SQLP: OK");
