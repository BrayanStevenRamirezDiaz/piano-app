"""Convierte en la PC un audio, PDF o foto en un archivo que la app de piano sabe abrir."""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AUDIO = {'.mp3', '.wav', '.m4a', '.flac', '.ogg', '.aac', '.opus'}
PARTITURA = {'.pdf', '.png', '.jpg', '.jpeg'}


def programa(nombre):
    """El programa instalado junto a este Python."""
    exe = Path(sys.executable).with_name(nombre + '.exe')
    return str(exe) if exe.exists() else nombre


def leer_partitura(origen, destino):
    # homr deja imágenes auxiliares junto a la entrada y podría pisar un .png con el mismo nombre:
    # trabaja sobre una copia y solo se trae la partitura.
    with tempfile.TemporaryDirectory() as carpeta:
        copia = Path(carpeta) / ('entrada' + origen.suffix.lower())
        shutil.copy(origen, copia)
        subprocess.run([programa('homr'), str(copia)], check=True)
        salida = copia.with_suffix('.musicxml')
        if salida.exists():
            shutil.move(salida, destino)


def convertir(origen):
    tipo = origen.suffix.lower()
    if not origen.is_file():
        raise ValueError('No encuentro el archivo.')
    if tipo in AUDIO:
        destino = origen.with_suffix('.mid')
    elif tipo in PARTITURA:
        destino = origen.with_suffix('.musicxml')
    else:
        raise ValueError('Solo sirven audios, PDF y fotos (png o jpg).')
    if destino.exists():
        raise ValueError(f'Ya existe {destino.name}. Muévelo o cámbiale el nombre.')
    if tipo in AUDIO:
        if tipo != '.wav' and not shutil.which('ffmpeg'):
            raise ValueError('Falta FFmpeg para abrir este audio. Instálalo y abre otra ventana.')
        lanzador = Path(__file__).with_name('transkun_run.py')
        subprocess.run([sys.executable, str(lanzador), str(origen), str(destino)], check=True)
    else:
        leer_partitura(origen, destino)
    if not destino.exists():
        raise ValueError('La herramienta terminó sin crear el archivo.')
    return destino


def main():
    if len(sys.argv) < 2:
        print('Arrastra un audio, PDF o foto sobre convertir.cmd.')
        return 1
    fallos = 0
    for ruta in sys.argv[1:]:
        try:
            destino = convertir(Path(ruta).resolve())
            print(f'Listo: {destino}')
            print('Pásalo al celular e impórtalo en la app. Puede tener errores: revísalo.')
        except (ValueError, OSError, subprocess.CalledProcessError) as error:
            print(f'No pude convertir {ruta}: {error}')
            fallos += 1
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main())
