/** Sin tildes ni mayúsculas, para que "alegria" encuentre "Alegría". */
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Verdadero si el título contiene todas las palabras buscadas, en cualquier orden. */
export function matches(title: string, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const haystack = normalize(title);
  return words.length > 0 && words.every((w) => haystack.includes(w));
}

/** Sitios donde buscar un archivo de una canción que aún no está guardada. */
export function searchLinks(query: string): { label: string; url: string }[] {
  const q = encodeURIComponent(query.trim());
  return [
    { label: 'BitMidi (archivos .mid)', url: `https://bitmidi.com/search?q=${q}` },
    { label: 'MuseScore (partituras)', url: `https://musescore.com/sheetmusic?text=${q}` },
    { label: 'Google (piano midi)', url: `https://www.google.com/search?q=${q}+piano+midi` },
  ];
}
