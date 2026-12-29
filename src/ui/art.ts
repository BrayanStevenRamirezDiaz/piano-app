/** El dibujo de una canción: la foto propia o su constelación. */
import type { Entry } from '../songs/entries';
import { constellationSvg } from './constellation';
import { h } from './dom';

/** Guarda las direcciones de las fotos para soltarlas al salir de la pantalla. */
export function artMaker() {
  let urls: string[] = [];
  return {
    art({ song, progress, photo }: Entry, className = ''): HTMLElement {
      const box = h('span', { className: `art ${className}` });
      if (!photo) {
        box.append(constellationSvg(song, progress?.clean ?? []));
        return box;
      }
      const url = URL.createObjectURL(photo);
      urls.push(url);
      box.append(h('img', { src: url, alt: '' }));
      return box;
    },
    clear() {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls = [];
    },
  };
}
