"""
Vistas de verificación del modelo (maqueta en arcilla con oclusión, o coloreado por unidad).

Uso:
  blender -b <archivo.blend | --factory-startup> --python scripts/blender/caroni_preview.py -- \
          --glb <opcional.glb> --mode clay|units --out <carpeta> [--prefix nombre_]
"""
import bpy, sys, os, math, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--glb")
ap.add_argument("--mode", default="clay", choices=["clay", "units"])
ap.add_argument("--out", required=True)
ap.add_argument("--prefix", default="")
ap.add_argument("--size", type=int, default=1100)
a = ap.parse_args(argv)
os.makedirs(a.out, exist_ok=True)

if a.glb:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.glb)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(o, do_unlink=True)

meshes = [o for o in sc.objects if o.type == "MESH"]
lo = Vector((1e9,) * 3)
hi = Vector((-1e9,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w))
        hi = Vector(map(max, hi, w))
center, size = (lo + hi) / 2, hi - lo

UNIT_COLORS = {
    "PB": (0.80, 0.55, 0.30), "Nivel1": (0.35, 0.60, 0.80), "Nivel2": (0.45, 0.75, 0.45),
    "PH": (0.75, 0.45, 0.70), "Estructura": (0.82, 0.82, 0.80),
}


def root(o):
    while o.parent:
        o = o.parent
    return o.name


if a.mode == "units":
    cache = {}
    for o in meshes:
        r = root(o)
        key = next((k for k in UNIT_COLORS if r.startswith(k)), "Estructura")
        shade = 1.0 if r.endswith("Norte") or key == "Estructura" else 0.62
        col = tuple(c * shade for c in UNIT_COLORS[key])
        m = cache.get((key, shade))
        if m is None:
            m = bpy.data.materials.new(f"u_{key}_{shade}")
            m.diffuse_color = (*col, 1)
            cache[(key, shade)] = m
        o.data = o.data.copy()
        o.data.materials.clear()
        o.data.materials.append(m)

sc.render.engine = "BLENDER_WORKBENCH"
sh = sc.display.shading
sh.light = "STUDIO"
sh.color_type = "MATERIAL" if a.mode == "units" else "SINGLE"
sh.single_color = (0.86, 0.85, 0.82)
sh.show_cavity = True
sh.cavity_type = "BOTH"
sh.show_shadows = True
sh.shadow_intensity = 0.45
sc.display.shading.use_dof = False
sc.render.film_transparent = False
sc.world = sc.world or bpy.data.worlds.new("w")
sc.render.resolution_x = sc.render.resolution_y = a.size
sc.display.render_aa = "16"

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 30
r = max(size.x, size.y, size.z)


def shoot(name, az, elev, dist, target_dz=0.1):
    t = center + Vector((0, 0, size.z * target_dz))
    ang = math.radians(az)
    cam.location = Vector((center.x + math.sin(ang) * dist, center.y - math.cos(ang) * dist, lo.z + elev))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(a.out, f"{a.prefix}{name}.png")
    bpy.ops.render.render(write_still=True)


shoot("frontal_izq", -35, 8.0, r * 1.35)
shoot("aerea", -30, size.z * 2.0, r * 1.7, 0.0)
if a.mode == "clay":
    # detalle de las terrazas curvas
    cam.data.lens = 50
    shoot("terrazas", -55, 14.0, r * 0.9, 0.05)
