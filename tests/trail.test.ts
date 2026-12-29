import { describe, expect, it } from 'vitest';
import { Trail } from '../src/ui/trail';

const walk = (...routes: string[]) => {
  const trail = new Trail();
  routes.forEach((route) => trail.visit(route));
  return trail;
};

describe('camino de pantallas para el botón "atrás"', () => {
  it('volver a una pantalla anterior retrocede en el historial', () => {
    const trail = walk('', 'canciones', 'cancion', 'practicar');
    expect(trail.previous).toBe('cancion');
    expect(trail.stepsTo('canciones')).toBe(-2);
    trail.visit('canciones');
    expect(trail.stepsTo('')).toBe(-1);
  });

  it('con el botón "atrás" de Android el camino se acorta', () => {
    const trail = walk('', 'canciones', 'cancion', 'canciones');
    expect(trail.previous).toBe('');
  });

  it('ir a una pantalla que no está detrás reemplaza la actual', () => {
    const trail = walk('', 'canciones');
    expect(trail.stepsTo('progreso')).toBe(0);
    trail.visit('progreso');
    expect(trail.previous).toBe('');
    expect(trail.stepsTo('')).toBe(-1);
  });

  it('ir a la pantalla en la que ya se está no hace nada', () => {
    expect(walk('', 'ajustes').stepsTo('ajustes')).toBeNull();
  });
});
