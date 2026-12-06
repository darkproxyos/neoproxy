#!/bin/bash
# Taller 3D: Blender 5.0.1 como módulo de Python (bpy) + mallas (scipy, trimesh, manifold3d, pymeshlab).
# Crea el entorno en $TALLER3D (por defecto /opt/taller3d). Idempotente.
set -e
D=${TALLER3D:-/opt/taller3d}
[ -x "$D/bin/python" ] || python3.11 -m venv "$D"
"$D/bin/pip" install -q bpy==5.0.1 numpy scipy trimesh rtree manifold3d pillow networkx pymeshlab
"$D/bin/python" -c "import bpy, manifold3d, trimesh, pymeshlab; print('taller 3d listo, Blender', bpy.app.version_string)"
