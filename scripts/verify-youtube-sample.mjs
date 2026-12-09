// Verifica una muestra de 10 canciones del catálogo contra YouTube.
//
// Para cada canción hace tres cosas:
//   1. Busca el videoId por título + artista (página de resultados, sin clave).
//   2. videos.list (1 unidad de cuota) para leer embeddable, duración y región.
//   3. Pide la página real del embed y mira si YouTube la deja reproducir.
//
// Importante: status.embeddable=true en la API NO garantiza que el embed
// funcione en el navegador. Por eso el paso 3 es la prueba de verdad.
//
// Uso: node scripts/verify-youtube-sample.mjs
// Escribe src/data/youtube-sample.json y imprime un resumen.

import { readFileSync, writeFileSync } from "node:fs";

const REFERER = "http://localhost:5173/";
const ROOT = new URL("..", import.meta.url).pathname;

// fetch con reintentos que devuelve ya el texto: la red puede fallar de forma
// pasajera, y leer el cuerpo (res.text) también puede cortarse. Reintentar
// todo junto evita confundir un corte de red con un video no reproducible.
async function fetchText(url, options, tries = 5) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, options);
      return await res.text();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw lastErr;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Las 10 canciones elegidas, variadas por ocasión.
const SAMPLE = [
  { key: "001", title: "La pelea con el diablo", artist: "Octavio Mesa", occasion: "Alborada" },
  { key: "007", title: "El chofer", artist: "Octavio Mesa", occasion: "Alborada" },
  { key: "013", title: "El analfabeta", artist: "Joaquín Bedoya", occasion: "Alborada" },
  { key: "059", title: "El farol borracho", artist: "Joaquín Bedoya", occasion: "Velitas" },
  { key: "065", title: "El mecánico", artist: "Edmundo Arias", occasion: "Velitas" },
  { key: "071", title: "El pescador de Barú", artist: "Los Warahuaco", occasion: "Velitas" },
  { key: "106", title: "Feliz Nochebuena", artist: "Rodolfo Aicardi", occasion: "Nochebuena" },
  { key: "112", title: "Fue por una cerveza", artist: "Pastor López", occasion: "Nochebuena" },
  { key: "151", title: "El año viejo", artist: "Tony Camargo", occasion: "Año Viejo" },
  { key: "157", title: "Feliz año", artist: "Octavio Mesa", occasion: "Año Viejo" },
];

// Lee VITE_YOUTUBE_API_KEY del archivo .env sin dependencias.
function readApiKey() {
  const env = readFileSync(ROOT + ".env", "utf8");
  const line = env.split("\n").find((l) => l.startsWith("VITE_YOUTUBE_API_KEY="));
  if (!line) throw new Error("Falta VITE_YOUTUBE_API_KEY en .env");
  return line.slice("VITE_YOUTUBE_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
}

// Paso 1: resolver el videoId desde la página de resultados de YouTube.
// No usa search.list porque su cuota diaria ya está agotada (429).
async function resolveVideoId(title, artist) {
  const q = encodeURIComponent(`${title} ${artist}`);
  const html = await fetchText(`https://www.youtube.com/results?search_query=${q}`, {
    headers: { Referer: REFERER, "Accept-Language": "es" },
  });
  const m = html.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
  return m ? m[1] : null;
}

// Paso 2: leer detalles del video con la Data API (1 unidad de cuota).
async function fetchVideoDetails(videoId, key) {
  const url =
    `https://www.googleapis.com/youtube/v3/videos` +
    `?part=status,contentDetails,snippet&id=${videoId}&key=${key}`;
  const data = JSON.parse(await fetchText(url, { headers: { Referer: REFERER } }));
  if (data.error) throw new Error(`videos.list ${data.error.code}: ${data.error.message}`);
  const item = data.items && data.items[0];
  if (!item) return null;
  return {
    channelTitle: item.snippet.channelTitle,
    embeddable: item.status.embeddable === true,
    duration: item.contentDetails.duration,
    regionRestriction: item.contentDetails.regionRestriction || null,
  };
}

// Paso 3: la prueba real. Pide la página del embed como lo haría el navegador
// desde localhost y mira el estado de reproducción embebida de YouTube.
async function checkRealEmbed(videoId) {
  const html = await fetchText(`https://www.youtube.com/embed/${videoId}`, {
    headers: { Referer: REFERER },
  });
  // El JSON viene escapado dentro del HTML: \"status\":\"OK\", \"playableInEmbed\":true.
  const status = (html.match(/\\?"status\\?":\\?"([A-Z_]+)\\?"/) || [])[1] || "DESCONOCIDO";
  const playable = /\\?"playableInEmbed\\?":true/.test(html);
  const ok = status === "OK" && playable;
  return { ok, status, playable };
}

async function main() {
  const key = readApiKey();
  const results = [];
  let quota = 0; // unidades de cuota de la Data API gastadas

  for (const song of SAMPLE) {
    await sleep(1200); // espaciar peticiones: YouTube limita ráfagas desde una IP
    const videoId = await resolveVideoId(song.title, song.artist);
    let details = null;
    if (videoId) {
      details = await fetchVideoDetails(videoId, key); // 1u
      quota += 1;
    }
    const embed = videoId ? await checkRealEmbed(videoId) : { ok: false, status: "SIN_ID", playable: false };

    const row = {
      key: song.key,
      title: song.title,
      artist: song.artist,
      occasion: song.occasion,
      videoId: videoId || null,
      channelTitle: details ? details.channelTitle : null,
      embeddableApi: details ? details.embeddable : null,
      embedRealOk: embed.ok,
    };
    results.push(row);

    const region = details && details.regionRestriction ? JSON.stringify(details.regionRestriction) : "sin restricción";
    console.log(
      `${song.key} ${song.title} — ${song.artist} [${song.occasion}]\n` +
        `   videoId=${videoId || "NINGUNO"} canal=${row.channelTitle || "-"}\n` +
        `   embeddable(API)=${row.embeddableApi} duración=${details ? details.duration : "-"} región=${region}\n` +
        `   embed real: ${embed.status} playableInEmbed=${embed.playable} -> ${embed.ok ? "REPRODUCE" : "NO reproduce"}`
    );
  }

  writeFileSync(ROOT + "src/data/youtube-sample.json", JSON.stringify(results, null, 2) + "\n");

  const okCount = results.filter((r) => r.embedRealOk).length;
  const failed = results.filter((r) => !r.embedRealOk);
  console.log(`\n=== RESUMEN ===`);
  console.log(`Tasa de éxito: ${okCount}/10 reproducen de verdad`);
  console.log(`Cuota Data API gastada: ${quota}u (search.list=0 por cuota agotada; videos.list=${quota}×1u)`);
  console.log(`No embebibles: ${failed.map((r) => `${r.key} (${r.title})`).join(", ") || "ninguna"}`);
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
