# Convertir audio, PDF o fotos (fase 3, experimental)

Se usa en la PC, no en el celular. Nada se envía a internet al convertir; los modelos se descargan la primera vez.

1. Una sola vez: ejecuta `instalar.ps1` en PowerShell.
2. Arrastra un archivo sobre `convertir.cmd`.
3. Pasa el `.mid` o `.musicxml` al celular e impórtalo en la app.

| Entrada | Herramienta | Salida | Licencia |
|---|---|---|---|
| Audio (mejor piano solo) | [Transkun](https://github.com/Yujia-Yan/Transkun) | `.mid` | MIT |
| PDF o foto de partitura | [homr](https://github.com/liebharc/homr) | `.musicxml` | AGPL-3.0 |
| Abrir MP3 y otros formatos | [FFmpeg](https://www.ffmpeg.org/legal.html) | | GPL-3.0 |

Estas herramientas se instalan aparte: su código no forma parte de la app. El resultado tendrá errores; conviene corregirlo en MuseScore.
