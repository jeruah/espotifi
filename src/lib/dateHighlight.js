// Decide which collection to highlight on home for the current date (RF-13).
//
// The calendar only changes the home highlight; every collection stays reachable
// on any date. We read the date in America/Bogota so a listener abroad sees the
// Colombian celebration, not their local day (RD-09).
//
// Spec-default boundaries (the owner may adjust later):
//   Alborada    Nov 30 evening through Dec 1
//   Velitas     Dec 7 evening through Dec 8
//   Nochebuena  Dec 24
//   Año Viejo   Dec 31
//   any other date -> Todo Diciembre (default)
//
// "Evening" is taken as 18:00 Bogota time for the Nov 30 and Dec 7 starts.

const BOGOTA_TIME_ZONE = 'America/Bogota';
const EVENING_HOUR = 18;

// Read month, day and hour as they are right now in Bogota, independent of the
// machine's own time zone. Intl formatting avoids manual UTC-offset math.
function bogotaParts(date) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: BOGOTA_TIME_ZONE,
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hour12: false
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value])
  );
  return {
    month: Number(parts.month),
    day: Number(parts.day),
    // "24" can appear for midnight depending on the locale; normalize to 0.
    hour: Number(parts.hour) % 24
  };
}

/**
 * Return the collection id to highlight for a given moment (defaults to now).
 * @param {Date} [now]
 * @returns {string} a COLLECTIONS id
 */
export function highlightedCollectionId(now = new Date()) {
  const { month, day, hour } = bogotaParts(now);

  // Alborada: Nov 30 from 18:00, and all of Dec 1.
  if (month === 11 && day === 30 && hour >= EVENING_HOUR) return 'alborada';
  if (month === 12 && day === 1) return 'alborada';

  // Velitas: Dec 7 from 18:00, and all of Dec 8.
  if (month === 12 && day === 7 && hour >= EVENING_HOUR) return 'velitas';
  if (month === 12 && day === 8) return 'velitas';

  // Nochebuena: Dec 24 (all day).
  if (month === 12 && day === 24) return 'nochebuena';

  // Año Viejo: Dec 31 (all day).
  if (month === 12 && day === 31) return 'anoviejo';

  // Any ordinary date defaults to the full repertoire.
  return 'todo';
}
