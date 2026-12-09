// The five songs the YouTube playback PoC exercises.
//
// These are editorial entries from catalogo_decembrino.md, chosen to be
// recognizable and to span the four occasions (Alborada, Velitas, Nochebuena,
// Año Viejo). Song 001 is the project priority.
//
// Candidate IDs resolved through the Data API for this five-song PoC.
// Metadata is fetched live. An ID alone does not establish playback.
export const YOUTUBE_POC_SONGS = [
  { key: '001', videoId: 'Ma78M6f7UHY', title: 'La pelea con el diablo', artist: 'Octavio Mesa', occasion: 'Alborada' },
  { key: '059', videoId: '4LQZeok9g_o', title: 'El farol borracho', artist: 'Joaquín Bedoya', occasion: 'Velitas' },
  { key: '106', videoId: 'lrWdjPZXR7I', title: 'Feliz Nochebuena', artist: 'Rodolfo Aicardi', occasion: 'Nochebuena' },
  { key: '151', videoId: 'Sd8qFu-KenA', title: 'El año viejo', artist: 'Tony Camargo', occasion: 'Año Viejo' },
  { key: '152', videoId: 'RgbFLWG5wOI', title: 'Faltan cinco pa’ las doce', artist: 'Néstor Zavarce', occasion: 'Año Viejo' }
];

// EXAMPLE videoIds used ONLY to exercise the IFrame Player, its controls,
// auto-advance and error handling WITHOUT a Data API key. These are EXAMPLE
// ids, not catalog data, and are kept clearly separate from the songs above.
// The real app never uses them.
//
// All four are official Blender Foundation "open movies": they live on the
// verified Blender channel, are released under Creative Commons, and are
// published specifically to be shared and embedded, so their owners allow
// embedding. That is why they are safe for a no-key demo (unlike the old
// 'jNQXAC9IVRw' "Me at the zoo", which blocks embedding and triggered the
// IFrame 101/150 error in the owner's browser).
//
// Each id was verified to be a real, public, 11-char video via YouTube's
// oEmbed endpoint returning HTTP 200:
//   https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json
//
//   aqz-KE-bpKQ  Big Buck Bunny (Blender) — https://youtu.be/aqz-KE-bpKQ
//   eRsGyueVLvQ  Sintel (Blender)         — https://youtu.be/eRsGyueVLvQ
//   TLkA0RELQ1g  Elephants Dream (Blender)— https://youtu.be/TLkA0RELQ1g
//   R6MlUcmOul8  Tears of Steel (Blender) — https://youtu.be/R6MlUcmOul8
export const EXAMPLE_IFRAME_VIDEO_IDS = [
  'aqz-KE-bpKQ',
  'eRsGyueVLvQ',
  'TLkA0RELQ1g',
  'R6MlUcmOul8'
];
