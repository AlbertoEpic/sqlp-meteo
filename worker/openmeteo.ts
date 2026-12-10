/** Isocero diario (m) desde Open-Meteo. Fuente NO oficial: etiquetar siempre en la UI. */
export async function isoceroDiarioOpenMeteo(lat: number, lon: number): Promise<Map<string, number>> {
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat}&longitude=${lon}` +
    "&hourly=freezing_level_height&timezone=Europe%2FMadrid&forecast_days=7";
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo: HTTP ${r.status}`);
  const data = (await r.json()) as {
    hourly?: { time?: string[]; freezing_level_height?: (number | null)[] };
  };
  const times = data.hourly?.time ?? [];
  const vals = data.hourly?.freezing_level_height ?? [];

  const porDia = new Map<string, number[]>();
  times.forEach((t, i) => {
    const v = vals[i];
    if (typeof v !== "number") return;
    const dia = t.slice(0, 10);
    porDia.set(dia, [...(porDia.get(dia) ?? []), v]);
  });

  const out = new Map<string, number>();
  for (const [dia, arr] of porDia) {
    const media = arr.reduce((a, b) => a + b, 0) / arr.length;
    out.set(dia, Math.round(media / 50) * 50); // redondeo a 50 m
  }
  return out;
}
