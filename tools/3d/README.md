# Taller 3D

Herramientas de Python + Blender (bpy) para modelar, renderizar, animar y preparar piezas para imprimir.
No forman parte del sitio (Next.js no las compila). Guía completa: `.claude/skills/taller-3d/SKILL.md`.

```bash
bash tools/3d/setup.sh                                   # /opt/taller3d (Blender 5.0.1 + mallas)
/opt/taller3d/bin/python tools/3d/prep.py modelo.glb busto.npz 0.6
/opt/taller3d/bin/python tools/3d/vestir.py config.json  # casco usable, frente + nuca, imanes, STL
/opt/taller3d/bin/python tools/3d/estudio.py r 32 900 heroe,giro frente.stl:sangre nuca.stl:granate
```
