// Local catalog filtering by title or artist (RF-04). This only filters the
// 200 curated entries already in memory; it makes no network search.

// Lower-case and strip accents so "cancion" matches "Canción" and "ano"
// matches "Año". Unicode NFD splits a letter from its accent mark; the regex
// then removes the combining marks.
function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Filter songs whose title or artist contains the query.
 * An empty or whitespace-only query returns the list unchanged (restores it).
 * @param {Array} songs
 * @param {string} query
 */
export function filterSongs(songs, query) {
  const needle = normalize(query.trim());
  if (needle === '') return songs;
  return songs.filter((song) => {
    const haystack = normalize(song.title + ' ' + song.artist);
    return haystack.includes(needle);
  });
}
