# SQLP Meteo - Puesta en marcha

## Resumen rápido
Aplicación Astro estática servida por el Worker de meteorología. Los pasos manuales están documentados aquí.

---

## Paso 2: Verificar zona Cloudflare
1. Login en https://dash.cloudflare.com
2. Comprobar que `soloquedalopeor.com` está en tu cuenta

## Paso 3: Crear KV namespace
```powershell
pnpm exec wrangler login
pnpm exec wrangler kv namespace create METEO
# Copiar el ID que devuelve
```

## Paso 4: Crear .dev.vars
Archivo `.dev.vars`:
```
AEMET_API_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
```
(Reemplazar con tu API key cuando la recibas)

## Paso 5: Reemplazar KV id en wrangler.toml
```toml
[[kv_namespaces]]
binding = "METEO"
id = "PEGA_AQUI_EL_ID_DEL_KV"
```

## Paso 6: Secretos en producción
```powershell
pnpm exec wrangler secret put AEMET_API_KEY
# Pegar API key
pnpm exec wrangler secret put REFRESH_TOKEN
# Pegar token (ej: "test-token")
```

## Paso 7: Probar en local
```powershell
pnpm dev
# Construye Astro y arranca el Worker con sus assets en http://localhost:8787/
```

La paleta de comandos se abre con Ctrl+K o ⌘+K. La búsqueda de publicaciones necesita el Worker: consulta el índice de SQLP a través de `/api/sqlp/posts`, que no está disponible en `astro preview`.

En otra terminal:
```powershell
curl.exe "http://localhost:8787/api/meteo/zonas"
curl.exe "http://localhost:8787/api/meteo?zona=pirineo-oscense"
```

La segunda petición devuelve `503` hasta que haya una previsión guardada en KV. Para probarla, configura `REFRESH_TOKEN` en `.dev.vars` y solicita el refresco:
```powershell
curl.exe -X POST -H "x-refresh-token: TU_TOKEN" "http://localhost:8787/api/refresh"
```

También puedes refrescar los datos locales sin token mientras `pnpm dev` está en marcha:
```powershell
curl.exe "http://localhost:8787/__scheduled"
```
Es necesario refrescar después de incorporar el detalle horario si KV solo contiene previsiones anteriores. Espera a que termine el refresco y recarga la página.

## Paso 8: Desplegar Worker
```powershell
pnpm build
pnpm exec wrangler deploy
```

Verificar: https://meteo.soloquedalopeor.com/api/meteo?zona=pirineo-oscense

## Paso 9: Ajustar CORS
El origen `http://localhost:4321` ya está permitido para probar la integración desde SQLP. Si usas otro puerto, añádelo a `ALLOWED_ORIGINS` en `wrangler.toml`:
```toml
[vars]
ALLOWED_ORIGINS = "https://www.soloquedalopeor.com,https://soloquedalopeor.com,http://localhost:4321,http://localhost:5001"
```

Redeploy: `pnpm exec wrangler deploy`

## Paso 10: Post de prueba en SQLP
En `../SQLP/src/content/posts/` crear post con:
```yaml
---
title: Mi ruta
meteo: pirineo-oscense/benasque
actividad: skimo
---
```

## Paso 11: Build final SQLP
```powershell
cd ../SQLP
pnpm build
```

---

**Estado actual:**
- ✅ Dependencias instaladas
- ✅ Build Astro completado; CSS y JS empaquetados
- ✅ Tipos del frontend y Worker validados
- ✅ KV ID configurado en wrangler.toml
- ✅ Datos locales: Worker refrescado, 2 puntos y 7 días de previsión desde AEMET
- ✅ Interfaz HTML+CSS+JS: página carga, selectors y fetch listos
- ⏳ Secretos de producción: configurar AEMET_API_KEY y REFRESH_TOKEN en Cloudflare
- ⏳ Despliegue: `pnpm exec wrangler deploy`

**Después de desplegar:**
1. Esperar a que el cron refresque los datos cada 2 horas (UTC) o forzar con `/api/refresh`
2. Verificar https://meteo.soloquedalopeor.com/
3. Integrar en SQLP: copiar `weather-island.ts` y `WeatherIsland.astro` según guía
