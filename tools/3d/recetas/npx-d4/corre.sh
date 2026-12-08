#!/bin/bash
# corre.sh SP DESDE CICLO "nota" — DESDE: 1 (forma), 2 (escultura), 25 (pase demonio), 26 (microdetalle), 27 (solo ojos D7), 3 (cortes); siempre: atributos + análisis
# SP: carpeta de trabajo (trellis_in/, hunyuan_in/, fusion/, faz/). Ver README.md.
SP=$1; D=$(cd "$(dirname "$0")" && pwd); PY="${PY:-/opt/taller3d/bin/python} -I -u"; mkdir -p $SP/faz/final; cd $SP/faz
F='Qt Plugin|Cannot load|^\s*$'
if [ "$2" -le 1 ]; then $PY $D/g3_corte.py $SP 10 50 2>&1 | grep -vE "$F" | tail -1; $PY $D/g3b_cables.py $SP | tail -1; $PY $D/g4a_funcional.py $SP | tail -1 | cut -c1-200; $PY $D/g5_film.py $SP | tail -1; fi
if [ "$2" -le 2 ]; then $PY $D/g4b_esculpir.py $SP 1400000 2>&1 | grep -vE "$F" | tail -2; fi
if [ "$2" -le 2 ] || [ "$2" -eq 25 ]; then $PY $D/g4d_demonio.py $SP 2>&1 | grep -vE "$F" | tail -3; fi
if [ "$2" -le 2 ] || [ "$2" -eq 25 ] || [ "$2" -eq 26 ]; then $PY $D/g4e_micro.py $SP 2>&1 | grep -vE "$F" | tail -4; fi
if [ "$2" -le 2 ] || [ "$2" -eq 25 ] || [ "$2" -eq 26 ] || [ "$2" -eq 27 ]; then $PY $D/g4f_ojos.py $SP 2>&1 | grep -vE "$F" | tail -4; fi
if [ "$2" -le 3 ] || [ "$2" -eq 25 ] || [ "$2" -eq 26 ] || [ "$2" -eq 27 ]; then $PY $D/g4c_piezas.py $SP 2>&1 | tail -1; fi
$PY $D/g5_prep.py $SP | tail -1
$PY $D/g7_analisis.py $SP "$3" "$4" 2>&1 | grep -vE "$F" | tail -2
