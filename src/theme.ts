// Paleta y utilidades visuales compartidas.

export const COLORS = {
  background: '#100e19',
  surface: '#1b1828',
  surfaceLight: '#262137',
  purple: '#8b5cf6',
  gold: '#e8bd68',
  text: '#ffffff',
  muted: '#9993aa',
  green: '#45c58b',
  red: '#f26d6d',
  amber: '#e8a33d',
  border: '#302a40',
} as const;

const SERIES_PALETTE = [
  '#e8bd68',
  '#8b5cf6',
  '#45c58b',
  '#59a8e8',
  '#e8776d',
  '#d98ad8',
  '#e8a33d',
  '#6dc7c2',
];

/** Color estable por serie (se usa como fondo del arte de reserva). */
export function colorForSeries(series: string): string {
  let hash = 0;
  for (let i = 0; i < series.length; i++) {
    hash = (hash * 31 + series.charCodeAt(i)) >>> 0;
  }
  return SERIES_PALETTE[hash % SERIES_PALETTE.length];
}

/** Iniciales de un nombre, para el arte de reserva. */
export function initialsOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
