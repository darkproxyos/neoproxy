"""Arma la serpiente completa en Blender a lo largo de un camino: cabeza (piezas de s1), cuerpo (tubo de cuerpo.py con la
textura de escamas), placas dorsales y conector de cola. Lo usan el render de pose y el render del dominio."""
import os, math
import numpy as np, bpy
from scipy.interpolate import CubicSpline
from cuerpo import tubo, radio, LARGO, R_REF, remuestrear, marcos

HERE = os.path.dirname(os.path.abspath(__file__))


def camino(ctrl_xy, alto_cuello=230.0, largo_cuello=420.0, giro=0.0, origen=(0, 0, 0), escala=1.0):
    """spline por puntos de planta (desde el collar a la cola); z = apoyado sobre el vientre + cuello erguido"""
    c = np.asarray(ctrl_xy, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    sp = CubicSpline(d, c, bc_type='natural'); t = np.linspace(0, d[-1], 4000); P = sp(t)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    if L[-1] < LARGO:                                                    # alargar en línea recta si falta
        dirr = (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2]); extra = np.arange(1, int(LARGO - L[-1]) + 30, 2.0)
        P = np.vstack([P, P[-1] + extra[:, None] * dirr]); L = np.r_[L, L[-1] + extra]
    P = P[L <= LARGO + 1]; L = L[L <= LARGO + 1]
    t_ = np.clip(L / largo_cuello, 0, 1)
    z = 0.74 * radio(L) + alto_cuello * (1 - t_ * t_ * (3 - 2 * t_))           # sale horizontal del collar: la cabeza mira al frente
    a = math.radians(giro); Rz = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    xy = P @ Rz.T
    return (np.c_[xy, z] * escala) + np.asarray(origen)


def mesh_obj(name, V, F, attrs=None, uv=None, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.full(len(F), smooth, bool))
    for k, v in (attrs or {}).items():
        if v.ndim == 2:
            a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
        else:
            a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(v, np.float32))
    if uv is not None:
        ul = me.uv_layers.new(name='UV'); ul.data.foreach_set('uv', np.asarray(uv, np.float32)[np.asarray(F).ravel()].ravel())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def mat_attr(name, emis=4.0, coat=0.25):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[out]
    if os.environ.get('ARCILLA'): b.inputs['Base Color'].default_value = (0.4, 0.4, 0.4, 1); b.inputs['Roughness'].default_value = 0.6; return m
    c = at('C', 'Color'); nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(at('MT'), b.inputs['Metallic']); nt.links.new(at('R'), b.inputs['Roughness'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = emis
    nt.links.new(at('E'), mul.inputs[0]); nt.links.new(c, b.inputs['Emission Color']); nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.2
    return m


def mat_escamas(tex_dir, emis=3.0, escala_v=1.0):
    m = bpy.data.materials.new('escamas'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    if os.environ.get('ARCILLA'): b.inputs['Base Color'].default_value = (0.4, 0.4, 0.4, 1); return m
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UV'
    def img(f, cs):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{tex_dir}/{f}'); n.image.colorspace_settings.name = cs
        n.interpolation = 'Cubic'; nt.links.new(uvn.outputs['UV'], n.inputs['Vector']); return n
    col = img('escamas_color.png', 'sRGB'); nor = img('escamas_normal.png', 'Non-Color'); em = img('escamas_emis.png', 'Non-Color'); orm = img('escamas_orm.png', 'Non-Color')
    nt.links.new(col.outputs['Color'], b.inputs['Base Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'UV'; nm.inputs['Strength'].default_value = 1.0
    nt.links.new(nor.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], b.inputs['Roughness']); nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = emis
    nt.links.new(em.outputs['Color'], mul.inputs[0]); nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Emission Color'].default_value = (0.05, 1.0, 0.18, 1)
    b.inputs['Coat Weight'].default_value = 0.35; b.inputs['Coat Roughness'].default_value = 0.25
    return m


def serpiente(P, cabeza_dir, piezas_dir, tex_dir, emis=4.0, nombre='snake', boca=0.0, paso_placa=24.0):
    """arma todo a lo largo del camino P (mm, mundo). boca = ángulo de la mandíbula en grados (0 cerrada)"""
    V, F, UV, M = tubo(P)
    cuerpo = mesh_obj(f'{nombre}_cuerpo', V, F, uv=UV); cuerpo.data.materials.append(mat_escamas(tex_dir, emis * 0.75))
    Q, s, T, N, B, r = M['Q'], M['s'], M['T'], M['N'], M['B'], M['r']
    # cabeza: adelante = -T(0), arriba = N(0)
    fw, up = -T[0], N[0]; right = np.cross(fw, up); Rm = np.stack([right, fw, up], 1)
    c_loc = np.array([0, -22.0, 0])
    objs = [cuerpo]
    for f in sorted(os.listdir(cabeza_dir)):
        if not f.endswith('.npz'): continue
        z = np.load(f'{cabeza_dir}/{f}'); nm = f[:-4]
        Vh = z['V'].astype(float) - c_loc
        if nm in ('mandibula', 'lengua', 'colmillos_inf') and boca:
            piv = np.array([0, -6.0, -6.0]) - c_loc; a = math.radians(-boca)
            Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
            Vh = (Vh - piv) @ Rx.T + piv
        o = mesh_obj(f'{nombre}_{nm}', Vh @ Rm.T + Q[0], z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')}, smooth=nm != 'lengua')
        o.data.materials.append(mat_attr(f'm_{nombre}_{nm}', emis)); objs.append(o)
    # placas dorsales: una malla con todas
    pz = np.load(f'{piezas_dir}/placa.npz'); Vp = pz['V'].astype(float)
    Vs, Fs, At = [], [], {k: [] for k in ('C', 'E', 'MT', 'R')}; o = 0
    for sk in np.arange(paso_placa * 0.6, LARGO - 150, paso_placa):
        i = int(np.searchsorted(s, sk)); sc = r[i] / R_REF
        W = Q[i] + sc * (Vp[:, :1] * B[i] + Vp[:, 1:2] * T[i] + Vp[:, 2:3] * N[i])
        Vs.append(W); Fs.append(pz['T'] + o); o += len(W)
        for k in At: At[k].append(pz[k])
    pl = mesh_obj(f'{nombre}_placas', np.vstack(Vs), np.vstack(Fs), {k: np.concatenate(v) for k, v in At.items()})
    pl.data.materials.append(mat_attr(f'm_{nombre}_placas', emis)); objs.append(pl)
    cz = np.load(f'{piezas_dir}/conector.npz'); i = len(Q) - 1; sc = max(r[i] / 4.2, 0.8)
    Vc = cz['V'].astype(float); W = Q[i] - T[i] * 3 + (Vc[:, :1] * B[i] + Vc[:, 1:2] * T[i] + Vc[:, 2:3] * N[i])
    co = mesh_obj(f'{nombre}_conector', W, cz['T'], {k: cz[k] for k in ('C', 'E', 'MT', 'R')}); co.data.materials.append(mat_attr(f'm_{nombre}_conector', emis)); objs.append(co)
    return objs, M
