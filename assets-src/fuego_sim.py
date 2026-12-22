"""Simula el fuego de la chimenea en 3D con Blender (Mantaflow) y guarda la llama proyectada, cuadro por cuadro.
Uso: blender -b --factory-startup --python fuego_sim.py -- carpeta_temporal"""
import bpy, sys, math, time, numpy as np
from pathlib import Path
out = Path(sys.argv[-1]); FIN = 112
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; s.frame_start = 1; s.frame_end = FIN; s.render.fps = 24
# focos repartidos entre los leños, cada uno con su propio ritmo
for i, (x, y, z, r, f) in enumerate([(-.42, .05, .12, .085, .8), (-.2, -.08, .2, .11, 1.15), (.03, .06, .27, .12, 1.4), (.25, -.05, .19, .105, 1.1), (.43, .06, .12, .08, .75)]):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=16, ring_count=8); o = bpy.context.object
    o.scale = (1.15, .8, .45)
    w = o.modifiers.new("F", "FLUID"); w.fluid_type = "FLOW"; q = w.flow_settings
    q.flow_type = "FIRE"; q.flow_behavior = "INFLOW"; q.fuel_amount = f; q.temperature = 1.5
    for k in range(1, FIN + 8, 7):
        q.fuel_amount = f * (.72 + .5 * math.sin(k * (.31 + .07 * i) + i * 2.1)); q.keyframe_insert("fuel_amount", frame=k)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1)); dom = bpy.context.object
dom.scale = (1.6, .9, 2.0); bpy.ops.object.transform_apply(scale=True)
m = dom.modifiers.new("F", "FLUID"); m.fluid_type = "DOMAIN"; d = m.domain_settings
d.domain_type = "GAS"; d.resolution_max = 88; d.cache_directory = str(out / "cache"); d.cache_type = "ALL"
d.cache_frame_start = 1; d.cache_frame_end = FIN; d.cache_data_format = "OPENVDB"
d.use_adaptive_timesteps = True; d.vorticity = .06; d.alpha = .6; d.beta = 1.2
d.burning_rate = .8; d.flame_vorticity = .08; d.flame_smoke = 0; d.flame_max_temp = 2.2; d.flame_ignition = 1.3
d.use_dissolve_smoke = True; d.dissolve_speed = 12
for b in ("front", "back", "left", "right", "top"): setattr(d, f"use_collision_border_{b}", False)
t = time.time(); bpy.context.view_layer.objects.active = dom
bpy.ops.fluid.bake_all(); print("horneado", round(time.time() - t), "s", flush=True)
fr = []
for k in range(1, FIN + 1):
    s.frame_set(k); e = dom.evaluated_get(bpy.context.evaluated_depsgraph_get()).modifiers["F"].domain_settings
    n = tuple(e.domain_resolution); a = np.empty(n[0] * n[1] * n[2], np.float32)
    if len(e.flame_grid) != a.size: print("cuadro", k, "vacio", len(e.flame_grid)); continue
    e.flame_grid.foreach_get(a); fr.append(a.reshape(n[2], n[1], n[0]).sum(1)[::-1])
if fr: np.save(out / "llama.npy", np.stack(fr)); print("guardado", np.stack(fr).shape, float(np.max(fr)), flush=True)
