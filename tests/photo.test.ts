import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSong } from '../src/songs/library';
import { fitSize, loadPhoto, removePhoto, savePhoto } from '../src/songs/photo';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
  del: async (key: string) => void store.delete(key),
  keys: async () => [...store.keys()],
}));
beforeEach(() => store.clear());
afterEach(() => vi.unstubAllGlobals());

describe('tamaño de la foto', () => {
  it('reduce el lado más largo a 512 sin deformar', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 512, height: 384 });
    expect(fitSize(1000, 2000)).toEqual({ width: 256, height: 512 });
  });

  it('no agranda las pequeñas ni deja un lado en cero', () => {
    expect(fitSize(100, 50)).toEqual({ width: 100, height: 50 });
    expect(fitSize(10000, 2)).toEqual({ width: 512, height: 1 });
  });
});

describe('guardar la foto', () => {
  it('si el archivo no es una imagen falla y no guarda nada', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('no es una imagen');
    });
    await expect(savePhoto('t', new Blob(['x']))).rejects.toThrow();
    expect(store.size).toBe(0);
  });

  it('se quita sola o junto con la canción', async () => {
    store.set('photo:a', new Blob()).set('photo:b', new Blob()).set('song:b', {});
    expect(await loadPhoto('a')).toBeInstanceOf(Blob);
    await removePhoto('a');
    await deleteSong('b');
    expect(store.size).toBe(0);
  });
});
