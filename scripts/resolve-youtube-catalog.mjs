// Resuelve las 200 canciones del catálogo a videoId de YouTube.
//
// Método (el mismo de la muestra de 10): busca en la PÁGINA DE RESULTADOS de
// YouTube por título + artista, sin usar search.list (0 unidades de cuota).
// De los primeros resultados prefiere los de canales oficiales o sellos
// conocidos (Discos Fuentes, Codiscos, "- Topic", etc.). Luego confirma con
// videos.list (1 unidad) si el video es embebible.
//
// NO inventa ids: si no encuentra un videoId, deja videoId:null y
// embeddable:false.
//
// Escribe src/data/youtube-catalog.json de forma INCREMENTAL: si el proceso se
// corta, lo ya resuelto queda guardado y una nueva corrida lo retoma.
//
// Uso: node scripts/resolve-youtube-catalog.mjs

import { readFileSync, writeFileSync, existsSync } from "node:fs";

const REFERER = "http://localhost:5173/";
const ROOT = new URL("..", import.meta.url).pathname;
const OUT = ROOT + "src/data/youtube-catalog.json";

// Pistas de "canal de confianza": sellos y canales oficiales del repertorio.
// Si un resultado viene de uno de estos, lo preferimos frente a subidas sueltas.
const TRUSTED = [
  "topic", // canales auto-generados "Artista - Topic" (audio oficial)
  "discos fuentes",
  "codiscos",
  "sonolux",
  "discos victoria",
  "fm discos",
  "ortega", // Discos Ortega
  "vevo",
  "oficial",
  "official",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch con reintentos que devuelve el texto. YouTube corta ráfagas desde una
// misma IP, así que reintentar con espera evita confundir un corte con un fallo
// real de contenido.
async function fetchText(url, options, tries = 5) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, options);
      return await res.text();
    } catch (e) {
      lastErr = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

// Extrae candidatos (videoId + título del resultado) de la página de resultados.
// El HTML trae un bloque JSON con "videoRenderer": {"videoId":..., ...,
// "ownerText"/"longBylineText" con el nombre del canal}. Lo parseamos de forma
// tolerante: por cada videoId tomamos el nombre de canal más cercano.
function parseCandidates(html) {
  const candidates = [];
  const seen = new Set();
  // Cada videoRenderer empieza con "videoId":"<id>" y poco después trae el canal.
  const re = /"videoId":"([A-Za-z0-9_-]{11})"([\s\S]{0,1200}?)"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    candidates.push({ id, channel: m[3] });
  }
  // Respaldo: si el patrón con canal no casó, al menos toma los videoIds en orden.
  if (candidates.length === 0) {
    const idRe = /"videoId":"([A-Za-z0-9_-]{11})"/g;
    let x;
    while ((x = idRe.exec(html)) !== null) {
      if (!seen.has(x[1])) {
        seen.add(x[1]);
        candidates.push({ id: x[1], channel: "" });
      }
    }
  }
  return candidates;
}

function isTrusted(channel) {
  const c = (channel || "").toLowerCase();
  return TRUSTED.some((t) => c.includes(t));
}

// Paso 1: resuelve el videoId prefiriendo canales de confianza. Si ninguno de
// los primeros candidatos es de confianza, usa el primer resultado (el más
// relevante según YouTube).
async function resolveVideoId(title, artist) {
  const q = encodeURIComponent(`${title} ${artist}`);
  const html = await fetchText(`https://www.youtube.com/results?search_query=${q}`, {
    // La cookie de consentimiento evita la página intersticial "Before you
    // continue", que a veces reemplaza los resultados y deja la búsqueda vacía.
    headers: { Referer: REFERER, "Accept-Language": "es", Cookie: "SOCS=CAI; CONSENT=YES+1" },
  });
  const candidates = parseCandidates(html).slice(0, 8);
  if (candidates.length === 0) return { videoId: null, channel: null };

  const artistLc = artist.toLowerCase();
  // Preferencia, de más fiable a menos:
  //  1) canal "Artista - Topic" (audio oficial auto-generado del artista),
  //  2) canal que contiene el nombre del artista,
  //  3) sello o canal oficial conocido,
  //  4) primer resultado (el más relevante según YouTube).
  const chosen =
    candidates.find((c) => (c.channel || "").toLowerCase().includes("topic") && (c.channel || "").toLowerCase().includes(artistLc.split(" ")[0])) ||
    candidates.find((c) => (c.channel || "").toLowerCase().includes("topic")) ||
    candidates.find((c) => (c.channel || "").toLowerCase().includes(artistLc)) ||
    candidates.find((c) => isTrusted(c.channel)) ||
    candidates[0];
  return { videoId: chosen.id, channel: chosen.channel || null };
}

// Paso 2: confirma embebible con videos.list (1u). Devuelve true/false, o null
// si la API no se pudo consultar (p. ej. cuota agotada) para no inventar.
async function confirmEmbeddable(videoId, key, quotaState) {
  if (quotaState.exhausted) return null;
  const url =
    `https://www.googleapis.com/youtube/v3/videos?part=status&id=${videoId}&key=${key}`;
  const text = await fetchText(url, { headers: { Referer: REFERER } });
  const data = JSON.parse(text);
  if (data.error) {
    if (data.error.code === 403 || data.error.code === 429) {
      quotaState.exhausted = true; // de aquí en adelante no gastamos más cuota
      return null;
    }
    throw new Error(`videos.list ${data.error.code}: ${data.error.message}`);
  }
  quotaState.used += 1;
  const item = data.items && data.items[0];
  if (!item) return false; // id no existe o fue retirado
  return item.status.embeddable === true;
}

function readApiKey() {
  const env = readFileSync(ROOT + ".env", "utf8");
  const line = env.split("\n").find((l) => l.startsWith("VITE_YOUTUBE_API_KEY="));
  if (!line) throw new Error("Falta VITE_YOUTUBE_API_KEY en .env");
  return line.slice("VITE_YOUTUBE_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
}

async function main() {
  const key = readApiKey();
  const catalog = JSON.parse(readFileSync(ROOT + "src/data/catalog.json", "utf8"));

  // Reanudar: si ya hay salida parcial, conserva lo resuelto y solo completa el resto.
  let out = [];
  if (existsSync(OUT)) {
    try {
      out = JSON.parse(readFileSync(OUT, "utf8"));
    } catch {
      out = [];
    }
  }
  const byKey = new Map(out.map((r) => [r.key, r]));
  const quotaState = { used: 0, exhausted: false };

  const result = [];
  for (const song of catalog) {
    // Si ya quedó resuelto con videoId en una corrida previa, no lo repetimos.
    const prev = byKey.get(song.key);
    if (prev && prev.videoId) {
      result.push(prev);
      continue;
    }

    await sleep(1100); // espaciar: YouTube limita ráfagas desde una misma IP
    let videoId = null;
    let embeddable = false;
    try {
      const r = await resolveVideoId(song.title, song.artist);
      videoId = r.videoId;
      if (videoId) {
        const emb = await confirmEmbeddable(videoId, key, quotaState);
        // Si la API no pudo confirmar (cuota), lo dejamos en false y lo anotamos.
        embeddable = emb === true;
        if (emb === null) videoId && (embeddable = false);
      }
    } catch (e) {
      console.error(`  ${song.key} error: ${e.message}`);
    }

    const row = {
      key: song.key,
      title: song.title,
      artist: song.artist,
      occasion: song.occasion,
      characterization: song.characterization,
      videoId: videoId || null,
      embeddable: embeddable,
    };
    result.push(row);
    byKey.set(song.key, row);

    // Persistir incrementalmente (orden del catálogo hasta donde vamos + ya resueltos).
    const ordered = catalog
      .map((s) => byKey.get(s.key))
      .filter(Boolean);
    writeFileSync(OUT, JSON.stringify(ordered, null, 2) + "\n");

    const tag = videoId ? (embeddable ? "EMB" : "no-emb") : "SIN-ID";
    console.log(`${song.key} ${tag} ${videoId || "-"} (cuota ${quotaState.used}u${quotaState.exhausted ? " AGOTADA" : ""})`);
  }

  // Escritura final en orden del catálogo.
  const ordered = catalog.map((s) => byKey.get(s.key)).filter(Boolean);
  writeFileSync(OUT, JSON.stringify(ordered, null, 2) + "\n");

  const resolved = ordered.filter((r) => r.videoId).length;
  const emb = ordered.filter((r) => r.embeddable).length;
  const unresolved = ordered.filter((r) => !r.videoId).map((r) => r.key);
  console.log(`\n=== RESUMEN ===`);
  console.log(`Total: ${ordered.length}`);
  console.log(`Con videoId: ${resolved}/200`);
  console.log(`Embeddable confirmado: ${emb}`);
  console.log(`Sin resolver: ${unresolved.length} -> ${unresolved.join(", ") || "ninguna"}`);
  console.log(`Cuota videos.list gastada: ${quotaState.used}u${quotaState.exhausted ? " (se agotó durante el proceso)" : ""}`);
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
