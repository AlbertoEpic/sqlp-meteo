interface ZonaResumen {
  id: string;
  nombre: string;
  altaMontana: boolean;
}

interface DiaPrevision {
  fecha: string;
  tMax: number | null;
  tMin: number | null;
  cielo: { codigo: string; descripcion: string } | null;
  probPrecipitacion: number | null;
  cotaNieve: number | null;
  isocero: { metros: number; fuente: "aemet" | "open-meteo" } | null;
}

interface PuntoPrevision {
  id: string;
  nombre: string;
  dias: DiaPrevision[];
}

interface Aludes {
  estado: "activa" | "finalizada" | "desconocido";
  elaborado: string | null;
  obsoleto: boolean;
  boletinUrl: string;
  fuente: "AEMET";
}

interface ZonaPrevision {
  zona: string;
  nombre: string;
  altaMontana: boolean;
  actualizado: string;
  puntos: PuntoPrevision[];
  aludes: Aludes | null;
  atribucion: string;
}

function elemento<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`No se encontró el elemento requerido: ${selector}`);
  return node;
}

const zonaSelect = elemento<HTMLSelectElement>("#zona");
const puntoSelect = elemento<HTMLSelectElement>("#punto");
const infoDiv = elemento<HTMLDivElement>("#info");
const atribucionDiv = elemento<HTMLParagraphElement>("#atribucion");
const errorDiv = elemento<HTMLDivElement>("#error");
const loadingDiv = elemento<HTMLDivElement>("#loading");
const aludesDiv = elemento<HTMLDivElement>("#aludes");
const diasDiv = elemento<HTMLDivElement>("#dias");

let datosZona: ZonaPrevision | null = null;
let zonaActual: ZonaResumen | null = null;
let zonasDisponibles: ZonaResumen[] = [];
let solicitudActual = 0;

function mostrarError(mensaje: string): void {
  errorDiv.textContent = mensaje;
  errorDiv.classList.remove("hidden");
}

function ocultarError(): void {
  errorDiv.textContent = "";
  errorDiv.classList.add("hidden");
}

function mostrarCarga(mensaje: string): void {
  loadingDiv.textContent = mensaje;
  loadingDiv.classList.remove("hidden");
}

function ocultarCarga(): void {
  loadingDiv.textContent = "";
  loadingDiv.classList.add("hidden");
}

function actualizarURL(zona?: string, punto?: string): void {
  const params = new URLSearchParams();
  if (zona) params.set("zona", zona);
  if (punto) params.set("punto", punto);
  const query = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
}

function crearOpcion(valor: string, texto: string): HTMLOptionElement {
  const opcion = document.createElement("option");
  opcion.value = valor;
  opcion.textContent = texto;
  return opcion;
}

function formatoFecha(fecha: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(`${fecha.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "fecha no disponible";
  return new Intl.DateTimeFormat("es-ES", options).format(date);
}

function valorConUnidad(valor: number | null, unidad: string): string {
  return valor === null ? "—" : `${valor}${unidad}`;
}

function mostrarActualizacion(actualizado: string): void {
  const fecha = new Date(actualizado);
  if (Number.isNaN(fecha.getTime())) {
    infoDiv.textContent = "No se pudo determinar cuándo se actualizaron los datos.";
    return;
  }

  const horas = (Date.now() - fecha.getTime()) / 3_600_000;
  if (horas > 12) {
    infoDiv.textContent = `Aviso: datos desactualizados hace ${Math.floor(horas)} h.`;
  } else {
    infoDiv.textContent = `Actualizado hace ${Math.max(0, Math.floor(horas))} h.`;
  }
}

function crearEnlaceBoletin(url: string): HTMLAnchorElement | null {
  try {
    const destino = new URL(url);
    if (destino.protocol !== "https:") return null;

    const enlace = document.createElement("a");
    enlace.href = destino.href;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    enlace.className = "text-highlight-700 dark:text-highlight-400 underline";
    enlace.textContent = "Consultar el boletín oficial de AEMET";
    return enlace;
  } catch {
    return null;
  }
}

function mostrarAludes(aludes: Aludes | null, altaMontana: boolean): void {
  aludesDiv.replaceChildren();
  aludesDiv.classList.add("hidden");
  if (!altaMontana || !aludes || aludes.estado === "finalizada") return;

  const contenido: HTMLElement[] = [];
  if (aludes.estado === "activa") {
    const estado = document.createElement("p");
    estado.className = "font-medium text-primary-900 dark:text-primary-50";
    estado.textContent = aludes.elaborado
      ? `Campaña activa. Boletín elaborado el ${formatoFecha(aludes.elaborado, { day: "2-digit", month: "2-digit", year: "numeric" })}.`
      : "Campaña activa.";
    contenido.push(estado);

    if (aludes.obsoleto) {
      const aviso = document.createElement("p");
      aviso.className = "mt-1 text-sm text-primary-700 dark:text-primary-200";
      aviso.textContent = "El boletín puede estar desactualizado.";
      contenido.push(aviso);
    }
  }

  const enlace = crearEnlaceBoletin(aludes.boletinUrl);
  if (enlace) {
    enlace.classList.add("mt-2", "inline-block");
    contenido.push(enlace);
  } else {
    const aviso = document.createElement("p");
    aviso.textContent = "El enlace al boletín oficial no está disponible.";
    contenido.push(aviso);
  }

  aludesDiv.append(...contenido);
  aludesDiv.classList.remove("hidden");
}

function mostrarDias(punto: PuntoPrevision): void {
  diasDiv.replaceChildren();
  let tieneIsoceroOpenMeteo = false;

  for (const dia of punto.dias.slice(0, 7)) {
    const tarjeta = document.createElement("article");
    tarjeta.className =
      "bg-white dark:bg-primary-900 rounded-xl border border-primary-200 dark:border-primary-700 shadow-lg p-4";

    const titulo = document.createElement("h2");
    titulo.className = "mb-3 font-bold text-primary-900 dark:text-primary-50";
    titulo.textContent = formatoFecha(dia.fecha, { weekday: "long", day: "numeric", month: "short" });
    tarjeta.append(titulo);

    const lista = document.createElement("dl");
    lista.className = "space-y-2 text-sm text-primary-700 dark:text-primary-200";
    const filas: Array<[string, string]> = [
      ["Temperatura máxima", valorConUnidad(dia.tMax, " °C")],
      ["Temperatura mínima", valorConUnidad(dia.tMin, " °C")],
      ["Cielo", dia.cielo?.descripcion || "—"],
      ["Probabilidad de precipitación", valorConUnidad(dia.probPrecipitacion, " %")],
      ["Cota de nieve", valorConUnidad(dia.cotaNieve, " m")],
      [
        dia.isocero?.fuente === "open-meteo" ? "Isocero*" : "Isocero",
        valorConUnidad(dia.isocero?.metros ?? null, " m"),
      ],
    ];

    for (const [etiqueta, valor] of filas) {
      const fila = document.createElement("div");
      const termino = document.createElement("dt");
      termino.className = "inline font-medium";
      termino.textContent = `${etiqueta}: `;
      const descripcion = document.createElement("dd");
      descripcion.className = "inline";
      descripcion.textContent = valor;
      fila.append(termino, descripcion);
      lista.append(fila);
    }

    if (dia.isocero?.fuente === "open-meteo") tieneIsoceroOpenMeteo = true;
    tarjeta.append(lista);
    diasDiv.append(tarjeta);
  }

  if (tieneIsoceroOpenMeteo) {
    const nota = document.createElement("p");
    nota.className = "col-span-full text-sm text-primary-600 dark:text-primary-300";
    nota.textContent = "* Isocero estimado con Open-Meteo, no oficial.";
    diasDiv.append(nota);
  }
}

function limpiarPrevision(): void {
  datosZona = null;
  infoDiv.textContent = "";
  atribucionDiv.textContent = "";
  diasDiv.replaceChildren();
  aludesDiv.replaceChildren();
  aludesDiv.classList.add("hidden");
}

async function cargarZona(zona: ZonaResumen, puntoSolicitado?: string): Promise<void> {
  const solicitud = ++solicitudActual;
  zonaActual = zona;
  datosZona = null;
  puntoSelect.replaceChildren(crearOpcion("", "Cargando puntos..."));
  limpiarPrevision();
  ocultarError();
  mostrarCarga("Cargando previsión...");

  try {
    const respuesta = await fetch(`/api/meteo?zona=${encodeURIComponent(zona.id)}`);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const datos = (await respuesta.json()) as ZonaPrevision;
    if (solicitud !== solicitudActual) return;

    datosZona = datos;
    puntoSelect.replaceChildren(crearOpcion("", "Selecciona un punto"));
    for (const punto of datos.puntos) {
      puntoSelect.append(crearOpcion(punto.id, punto.nombre));
    }

    atribucionDiv.textContent = datos.atribucion;
    mostrarActualizacion(datos.actualizado);

    const puntoValido = datos.puntos.find((punto) => punto.id === puntoSolicitado);
    puntoSelect.value = puntoValido?.id ?? "";
    if (puntoValido) {
      mostrarPunto(puntoValido);
    } else if (puntoSolicitado) {
      actualizarURL(zona.id);
    }
  } catch (error) {
    if (solicitud !== solicitudActual) return;
    limpiarPrevision();
    puntoSelect.replaceChildren(crearOpcion("", "No se pudieron cargar los puntos"));
    mostrarError(`Error al cargar la previsión: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    if (solicitud === solicitudActual) ocultarCarga();
  }
}

function mostrarPunto(punto: PuntoPrevision): void {
  if (!datosZona || !zonaActual) return;
  actualizarURL(zonaActual.id, punto.id);
  mostrarDias(punto);
  mostrarAludes(datosZona.aludes, zonaActual.altaMontana);
}

async function cargarZonas(): Promise<void> {
  ocultarError();
  mostrarCarga("Cargando zonas...");

  try {
    const respuesta = await fetch("/api/meteo/zonas");
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const zonas = (await respuesta.json()) as ZonaResumen[];
    zonasDisponibles = zonas;

    zonaSelect.replaceChildren(crearOpcion("", "Selecciona una zona"));
    for (const zona of zonas) {
      zonaSelect.append(crearOpcion(zona.id, zona.nombre));
    }

    const params = new URLSearchParams(window.location.search);
    const zonaSolicitada = zonas.find((zona) => zona.id === params.get("zona"));
    if (zonaSolicitada) {
      zonaSelect.value = zonaSolicitada.id;
      await cargarZona(zonaSolicitada, params.get("punto") ?? undefined);
    } else if (params.has("zona")) {
      actualizarURL();
      mostrarError("La zona indicada en el enlace no existe.");
    }
  } catch (error) {
    mostrarError(`Error al cargar las zonas: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    ocultarCarga();
  }
}

zonaSelect.addEventListener("change", () => {
  zonaActual = null;
  limpiarPrevision();
  puntoSelect.replaceChildren(crearOpcion("", "Selecciona una zona"));
  const seleccionada = zonaSelect.value;
  actualizarURL(seleccionada || undefined);
  const zonaEncontrada = zonasDisponibles.find((zona) => zona.id === seleccionada);
  if (zonaEncontrada) {
    void cargarZona(zonaEncontrada);
  } else {
    solicitudActual++;
    ocultarCarga();
    ocultarError();
  }
});

puntoSelect.addEventListener("change", () => {
  const punto = datosZona?.puntos.find((item) => item.id === puntoSelect.value);
  if (punto) mostrarPunto(punto);
  else {
    if (zonaActual) actualizarURL(zonaActual.id);
    diasDiv.replaceChildren();
    aludesDiv.replaceChildren();
    aludesDiv.classList.add("hidden");
  }
});

void cargarZonas();
