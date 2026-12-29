/** Foto propia de una canción. Se reduce y se guarda solo en este celular. */
import { del, get, set } from 'idb-keyval';
import { COLOR } from '../ui/theme';

export const PHOTO_SIDE = 512;

/** Medidas con el lado más largo en `max` como mucho, sin agrandar ni deformar. */
export function fitSize(width: number, height: number, max = PHOTO_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Pasa la imagen a JPEG pequeño. Falla si el archivo no es una imagen que el navegador abra. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, fitSize(image.width, image.height));
    const context = canvas.getContext('2d')!;
    // JPEG no tiene transparencia: sin este fondo saldría negra.
    context.fillStyle = COLOR.night;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo reducir la imagen.'))), 'image/jpeg', 0.85),
    );
  } finally {
    image.close();
  }
}

export const loadPhoto = (id: string) => get<Blob>(`photo:${id}`);
export const savePhoto = async (id: string, file: Blob) => set(`photo:${id}`, await shrink(file));
export const removePhoto = (id: string) => del(`photo:${id}`);
