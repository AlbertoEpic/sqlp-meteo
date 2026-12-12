import type {
  Icono,
  PuntoDetalle,
  AludesZona,
  ZonaLigera,
} from "../../worker/types";

const API_BASE = "/api/meteo";

function getSvgIcon(icono: Icono): string {
  const icons: Record<Icono, string> = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
    partly: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2a1 1 0 0 0-1 1v2a1 1 0 0 0 2 0V3a1 1 0 0 0-1-1zm8 8a1 1 0 0 0-1 1v2a1 1 0 0 0 2 0v-2a1 1 0 0 0-1-1zM7.6 5.05a1 1 0 1 0-1.4 1.4l1.4 1.4a1 1 0 0 0 .7.3 1 1 0 0 0 .7-1.7L7.6 5.05zm8.8 8.8a1 1 0 0 0-.7.3l-1.4 1.4a1 1 0 0 0 1.4 1.4l1.4-1.4a1 1 0 0 0-1-1.7zM4 12a1 1 0 0 0-1-1H1a1 1 0 0 0 0 2h2a1 1 0 0 0 1-1zm4 6a4 4 0 0 0 4 4h2a6 6 0 0 1-6-6v2a4 4 0 0 0 4 4z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg>',
    fog: '<svg viewBox="0 0 24 24" fill="currentColor"><line x1="4" y1="8" x2="20" y2="8" stroke="currentColor" stroke-width="2"/><line x1="4" y1="14" x2="20" y2="14" stroke="currentColor" stroke-width="2"/><line x1="4" y1="20" x2="20" y2="20" stroke="currentColor" stroke-width="2"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 16a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2H5z"/><line x1="7" y1="20" x2="7" y2="22"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="17" y1="20" x2="17" y2="22"/></svg>',
    snow: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/></svg>',
    storm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  };
  return icons[icono] || icons.cloud;
}

function obtenerTemperatura(altitud: number, minTemp: number, maxTemp: number): string {
  if (altitud < 1000) return "blue";
  if (altitud < 1500) return "lightblue";
  if (altitud < 2000) return "white";
  if (altitud < 2500) return "lightyellow";
  return "orange";
}

function crearResumenDias(punto: PuntoDetalle): HTMLElement {
  const container = document.createElement("div");
  container.className = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4";

  punto.dias.forEach((dia) => {
    const card = document.createElement("div");
    card.className =
      "bg-primary-50 dark:bg-primary-800 rounded-lg p-4 border border-primary-200 dark:border-primary-600";

    const fecha = new Date(dia.fecha + "T00:00").toLocaleDateString("es-ES", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

    const icono = dia.cielo ? getSvgIcon(dia.cielo.icono) : getSvgIcon("cloud");

    const precip = dia.nieve > 0 ? `${dia.nieve} cm nieve` : `${dia.precipitacion} mm lluvia`;
    const isocero = dia.isocero ? `Isocero: ${dia.isocero.metros} m` : "";

    card.innerHTML = `
      <div class="text-sm font-semibold text-primary-900 dark:text-primary-50 mb-2">${fecha}</div>
      <div class="flex justify-center mb-3 h-8 w-8">${icono}</div>
      <div class="text-sm text-primary-900 dark:text-primary-50">
        ${dia.tMax !== null ? Math.round(dia.tMax) : "-"}° / ${dia.tMin !== null ? Math.round(dia.tMin) : "-"}°
      </div>
      <div class="text-xs text-primary-600 dark:text-primary-400 mt-2">${precip}</div>
      ${isocero ? `<div class="text-xs text-primary-600 dark:text-primary-400">${isocero}</div>` : ""}
    `;
    container.appendChild(card);
  });

  return container;
}

function crearMeteograma(punto: PuntoDetalle, altitud: number): HTMLElement {
  const container = document.createElement("div");
  const nivel = punto.niveles.find((n) => n.altitud === altitud) || punto.niveles[0];
  const numHoras = punto.horas.length;
  const colAnchoX = (1092 - 48) / 56;
  const alturaFila = 540 / 5;

  let svgContent = `<svg viewBox="0 0 1100 540" role="img" aria-label="Meteograma de 56 períodos de 3 horas" class="w-full" style="min-width: 820px;">
    <defs>
      <pattern id="diagonal" x="0" y="0" width="4" height="4" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="4" y2="4" stroke="red" stroke-width="1"/>
      </pattern>
    </defs>`;

  for (let i = 0; i < numHoras; i++) {
    const dia = Math.floor(i / 8);
    const color = dia % 2 === 0 ? "rgba(0,0,0,0.02)" : "rgba(0,0,0,0.05)";
    const x1 = 48 + i * colAnchoX;
    svgContent += `<rect x="${x1}" y="0" width="${colAnchoX}" height="540" fill="${color}"/>`;
  }

  const tempMin = -10,
    tempMax = 40;
  const tempHeight = alturaFila - 20;

  for (let i = 0; i < numHoras; i++) {
    const temp = nivel.temp[i];
    const x = 48 + i * colAnchoX + colAnchoX / 2;

    if (temp !== null) {
      const y =
        alturaFila - 10 - ((temp - tempMin) / (tempMax - tempMin)) * tempHeight;
      const color = temp < 0 ? "#0066cc" : "#ff9900";
      svgContent += `<circle cx="${x}" cy="${y}" r="2" fill="${color}"/>`;
    }
  }

  if (punto.isocero) {
    for (let i = 0; i < punto.isocero.length; i++) {
      const isoceroAlt = punto.isocero[i];
      if (isoceroAlt !== null) {
        const x = 48 + i * colAnchoX + colAnchoX / 2;
        const y = alturaFila * 0.5;
        svgContent += `<line x1="${x}" y1="${y - 5}" x2="${x}" y2="${y + 5}" stroke="green" stroke-width="1"/>`;
      }
    }
  }

  svgContent += `</svg>`;

  container.innerHTML = svgContent;
  return container;
}

function crearTablaAltitud(punto: PuntoDetalle): HTMLElement {
  const table = document.createElement("table");
  table.className = "w-full border-collapse text-sm";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headerRow.innerHTML = '<th class="sticky left-0 bg-primary-100 dark:bg-primary-800 p-2 text-left">Hora</th>';

  for (let d = 0; d < 7; d++) {
    const horas = ["09:00", "15:00", "21:00"];
    horas.forEach((h) => {
      const th = document.createElement("th");
      th.className = "p-2 text-center bg-primary-100 dark:bg-primary-800 text-xs";
      th.textContent = h;
      headerRow.appendChild(th);
    });
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  punto.niveles.forEach((nivel) => {
    const row = document.createElement("tr");
    const color = obtenerTemperatura(nivel.altitud, 0, 30);
    row.className = "border-b border-primary-200 dark:border-primary-700";

    const cell = document.createElement("td");
    cell.className = `sticky left-0 p-2 font-semibold text-xs bg-${color}`;
    cell.textContent = `${nivel.altitud} m`;
    row.appendChild(cell);

    for (let i = 0; i < Math.min(punto.horas.length, 56); i++) {
      const td = document.createElement("td");
      td.className = "p-2 text-center text-xs border-r border-primary-200 dark:border-primary-700";
      td.textContent = `${nivel.temp[i] !== null ? Math.round(nivel.temp[i]) : "-"}°`;
      row.appendChild(td);
    }
    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  return table;
}

function crearAludesHTML(aludesZona: AludesZona, homeUrl: string): HTMLElement {
  const container = document.createElement("div");

  if (!aludesZona.habilitado || aludesZona.boletines.length === 0) {
    container.innerHTML = `
      <p class="text-primary-600 dark:text-primary-300 mb-3">
        Consulta el boletín oficial en 
        <a href="${homeUrl}" class="text-highlight-600 dark:text-highlight-400 underline" target="_blank">aludes.aragon.es</a>
      </p>
      <p class="text-xs text-primary-500 dark:text-primary-400">
        Esta información no sustituye la formación, la experiencia y el buen juicio.
      </p>
    `;
    return container;
  }

  aludesZona.boletines.forEach((boletin) => {
    const seccion = document.createElement("div");
    seccion.className = "mb-6 pb-6 border-b border-primary-200 dark:border-primary-700 last:border-b-0";

    const coloresNivel: Record<number, string> = {
      1: "#CCFF66",
      2: "#FFFF00",
      3: "#FF9900",
      4: "#FF0000",
      5: "url(#diagonal)",
    };

    let html = `<h3 class="font-semibold text-primary-900 dark:text-primary-50 mb-3">${boletin.regiones.map((r) => r.nombre).join(", ")}</h3>`;

    boletin.peligro.forEach((p) => {
      const bgColor = coloresNivel[p.nivel] || "#CCFF66";
      html += `<div class="inline-block mr-2 mb-2 px-3 py-1 rounded text-sm font-semibold" style="background-color: ${bgColor}; color: ${p.nivel >= 4 ? "white" : "black"}">
        ${p.nivel}. ${p.nombre}
      </div>`;
    });

    html += `<div class="text-xs text-primary-600 dark:text-primary-300 mt-3">
      Publicado: ${boletin.publicado || "N/A"}<br/>
      Válido: ${boletin.validoDesde} - ${boletin.validoHasta}
    </div>`;

    if (boletin.textos.resumen?.detalle) {
      html += `<p class="text-sm text-primary-700 dark:text-primary-200 mt-3">${boletin.textos.resumen.detalle}</p>`;
    }

    html += `<p class="text-xs text-primary-500 dark:text-primary-400 mt-3">
      Esta información no sustituye la formación, la experiencia y el buen juicio.
    </p>`;

    seccion.innerHTML = html;
    container.appendChild(seccion);
  });

  return container;
}

async function cargarZonas() {
  console.log("cargarZonas() called, API_BASE:", API_BASE);
  try {
    const url = `${API_BASE}/zonas`;
    console.log("Fetching from:", url);
    const res = await fetch(url);
    console.log("Response status:", res.status, res.ok);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const zonas = (await res.json()) as ZonaLigera[];
    console.log("Zonas loaded:", zonas);
    
    // Solo llenar el select si está vacío (en la carga inicial)
    const select = document.getElementById("zona-select") as HTMLSelectElement;
    if (select.options.length === 1 && select.options[0].value === "") {
      select.innerHTML = '<option value="">Selecciona zona...</option>';
      zonas.forEach((zona) => {
        const option = document.createElement("option");
        option.value = zona.zona;
        option.textContent = zona.nombre;
        select.appendChild(option);
      });
    }

    return zonas;
  } catch (error) {
    console.error("Error cargando zonas:", error, "URL:", `${API_BASE}/zonas`);
    mostrarError("Error cargando zonas");
    return [];
  }
}

function mostrarError(msg: string) {
  const errorDiv = document.getElementById("estado-error")!;
  errorDiv.textContent = msg;
  errorDiv.classList.remove("hidden");
}

async function cargarPunto(zona: string, punto: string, altitud: number) {
  const loadDiv = document.getElementById("estado-carga")!;
  loadDiv.classList.remove("hidden");

  try {
    console.log("cargarPunto:", zona, punto, altitud);
    const url = `${API_BASE}/punto?zona=${zona}&punto=${punto}`;
    console.log("Fetching from:", url);
    const res = await fetch(url);
    console.log("Response status:", res.status);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const puntoData = (await res.json()) as PuntoDetalle;
    console.log("puntoData loaded:", puntoData);

    const resumenContainer = document.getElementById("resumen-container")!;
    const meteogramaContainer = document.getElementById("meteograma-container")!;
    const tablaContainer = document.getElementById("tabla-container")!;

    resumenContainer.replaceChildren(crearResumenDias(puntoData));
    meteogramaContainer.replaceChildren(crearMeteograma(puntoData, altitud));
    tablaContainer.replaceChildren(crearTablaAltitud(puntoData));

    history.replaceState(null, "", `?zona=${zona}&punto=${punto}&alt=${altitud}`);

    loadDiv.classList.add("hidden");
  } catch (error) {
    console.error("Error cargando punto:", error);
    mostrarError("Error cargando datos del punto");
  }
}

async function cargarAludes(zona: string) {
  try {
    const res = await fetch(`${API_BASE}/aludes?zona=${zona}`);
    const aludesData = (await res.json()) as AludesZona;

    const container = document.getElementById("aludes-container")!;
    container.replaceChildren(crearAludesHTML(aludesData, aludesData.homeUrl));

    if (aludesData.obsoleto) {
      document.getElementById("actualizacion-warning")?.classList.remove("hidden");
    }
  } catch (error) {
    console.error("Error cargando aludes", error);
  }
}

document.getElementById("zona-select")?.addEventListener("change", async (e) => {
  const zona = (e.target as HTMLSelectElement).value;
  if (!zona) return;

  const puntoSelect = document.getElementById("punto-select") as HTMLSelectElement;
  puntoSelect.innerHTML = '<option value="">Cargando puntos...</option>';

  const zonas = await cargarZonas();
  const zonaData = zonas.find((z) => z.zona === zona);

  if (zonaData) {
    puntoSelect.innerHTML = '<option value="">Selecciona punto...</option>';
    zonaData.puntos.forEach((p) => {
      const option = document.createElement("option");
      option.value = p.id;
      option.textContent = p.nombre;
      puntoSelect.appendChild(option);
    });

    cargarAludes(zona);
  }
});

document.getElementById("punto-select")?.addEventListener("change", (e) => {
  console.log("punto-select changed");
  const punto = (e.target as HTMLSelectElement).value;
  const zonaSelect = document.getElementById("zona-select") as HTMLSelectElement;
  console.log("zonaSelect:", zonaSelect, "value:", zonaSelect?.value);
  const zona = zonaSelect?.value;

  if (!punto || !zona) {
    console.log("punto o zona empty:", punto, zona);
    return;
  }

  setTimeout(() => {
    cargarPunto(zona, punto, 2000);
  }, 100);
});

document.addEventListener("DOMContentLoaded", () => {
  console.log("DOMContentLoaded, calling cargarZonas()");
  cargarZonas();
});
