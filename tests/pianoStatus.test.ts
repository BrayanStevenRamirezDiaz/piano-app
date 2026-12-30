import { describe, expect, it } from 'vitest';
import { pianoLabel } from '../src/ui/pianoStatus';

describe('pianoLabel', () => {
  it('separa el nombre del piano conectado', () => {
    expect(pianoLabel({ kind: 'connected', text: 'Piano conectado: CASIO USB-MIDI' })).toEqual({
      title: 'Piano conectado',
      detail: 'CASIO USB-MIDI',
    });
  });

  it('dice claro cuando no hay piano', () => {
    expect(pianoLabel({ kind: 'idle', text: 'Piano sin conectar' })).toEqual({
      title: 'Sin piano conectado',
      detail: 'Puedes tocar en la pantalla',
    });
  });

  it('muestra completo lo que va mal', () => {
    const text = 'No veo ningún piano: revisa el cable';
    expect(pianoLabel({ kind: 'empty', text })).toEqual({ title: 'Sin piano conectado', detail: text });
  });
});
