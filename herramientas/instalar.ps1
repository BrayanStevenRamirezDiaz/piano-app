# Instala en la PC las herramientas que convierten audio, PDF y fotos.
# Descarga varios cientos de MB. Todo queda en la carpeta piano-herramientas de tu usuario.
$ErrorActionPreference = 'Stop'
$destino = Join-Path $env:USERPROFILE 'piano-herramientas'

function Test-Paso($nombre) { if ($LASTEXITCODE -ne 0) { throw "Falló: $nombre" } }

# Las herramientas todavía no funcionan con Python 3.15; se añade el 3.11 sin quitar el otro.
py install 3.11; Test-Paso 'instalar Python 3.11'
py -V:3.11 -m venv $destino; Test-Paso 'crear la carpeta de herramientas'
$python = Join-Path $destino 'Scripts\python.exe'
& $python -m pip install --upgrade pip; Test-Paso 'actualizar pip'
& $python -m pip install numpy; Test-Paso 'instalar numpy'
# ncls 0.0.68 es la última versión con paquete ya compilado para Windows.
# Transkun usa pkg_resources, que setuptools quitó a partir de la versión 81.
& $python -m pip install 'setuptools<81' 'ncls==0.0.68' 'transkun==2.0.1' 'homr[cpu]==1.0.0'; Test-Paso 'instalar transkun y homr'
winget install --id Gyan.FFmpeg.Essentials --exact; Test-Paso 'instalar FFmpeg'
Write-Host "Listo. Arrastra un archivo sobre convertir.cmd."
