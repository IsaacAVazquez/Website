/**
 * The address to load a crest from when it is drawn `drawnPx` CSS pixels wide.
 * ESPN's logos are 500 pixels wide and up, and its image combiner sends the
 * same logo at the size it is asked for, so this asks for three times the
 * drawn size, which a 3x phone needs. The crests football-data.org and MLB
 * serve come in one size each, so those addresses pass through.
 */
export function crestUrl(src: string, drawnPx: number): string {
  const logo = /^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/[^?#]+)$/.exec(src)?.[1];
  const px = drawnPx * 3;
  return logo ? `https://a.espncdn.com/combiner/i?img=${logo}&w=${px}&h=${px}` : src;
}
