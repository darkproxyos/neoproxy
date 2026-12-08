#!/bin/bash
# Ensambla los dos videos: reel D7 (Instagram) y promo NEOPROXY. Requiere los cuadros ya renderizados.
D=$(cd "$(dirname "$0")" && pwd); SP=${1:?carpeta de trabajo}; PY="/opt/taller3d/bin/python -I"; set -e
cd $SP
# --- reel D7 ---
$PY $D/../recetas/npx-d4/g12_post.py reel/d7 reel/d7_post todo
$PY $D/../recetas/npx-d4/g13_sonido.py reel/d7/plan.json reel/d7_sonido.wav
ffmpeg -nostdin -v error -y -framerate 24 -i reel/d7_post/p_%04d.png -i reel/d7_sonido.wav \
  -vf "noise=alls=5:allf=t+u,format=yuv420p" -af "loudnorm=I=-14:TP=-1.5:LRA=11" \
  -c:v libx264 -preset slow -crf 17 -profile:v high -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest reel/npx-d7-reel.mp4
# --- promo ---
cd promo_np
$PY $D/g16_banda.py $PWD banda.wav
ffmpeg -nostdin -v error -y -framerate 24 -i cuadros/p_%04d.jpg -i banda.wav \
  -vf "noise=alls=6:allf=t+u,format=yuv420p" -af "loudnorm=I=-14:TP=-1.5:LRA=11" \
  -c:v libx264 -preset slow -crf 17 -profile:v high -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest neoproxy-organismo.mp4
ls -la $SP/reel/npx-d7-reel.mp4 $SP/promo_np/neoproxy-organismo.mp4
echo ENSAMBLADO
