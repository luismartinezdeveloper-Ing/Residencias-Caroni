"""
Residencias Caroní: GLB de alta calidad para el Estudio 3D (Fase A: texturas y luz).

Parte de la escena que produce caroni_build.py (geometría + UV métricas) y genera un GLB solo
para el estudio three.js. El GLB de Google Maps (residencias_caroni_model.glb, glTF básico < 5 MB)
NO se toca: Maps exige glTF sin extensiones; aquí usamos WebP + Draco + mapas de relieve.

  1. Materiales PBR reales (Poly Haven, CC0): color, rugosidad y normal por acabado.
  2. Segundo mapa UV ("AO") en un único atlas para todo el edificio.
  3. Oclusión ambiental horneada con Cycles en ese atlas (sombra de contacto en juntas, aleros,
     jardineras y losas): es lo que hace que la maqueta web se lea como un render.
  4. Exportación glTF con occlusionTexture en TEXCOORD_1, tangentes, WebP y Draco.

Uso (desde la raíz del repo; texturas con scripts/fetch-polyhaven-textures.mjs):
  blender -b assets-source/build/caroni_build.blend \
          --python scripts/blender/caroni_studio_materials.py -- \
          --tex assets-source/textures/polyhaven --out public/models/residencias_caroni_studio.glb

Ingeniería de Software: Ing. Luis Martinez · Arquitectura: Añil Arquitectura — Arq. Juan Carlos Láncara
"""
import bpy, sys, os, argparse, time

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--tex", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--ao-size", type=int, default=4096)
ap.add_argument("--ao-samples", type=int, default=48)
ap.add_argument("--ao-distance", type=float, default=2.4)
ap.add_argument("--skip-bake", action="store_true")
ap.add_argument("--plants", default="assets-source/textures/polyhaven-models")
ap.add_argument("--no-vegetation", action="store_true")
ap.add_argument("--pool-source", default="public/models/residencias_caroni_model.glb")
ap.add_argument("--clad-side-facades", action="store_true", help="paneles de piedra clara en las fachadas laterales (renders); por defecto concreto visto")
ap.add_argument("--reuse-ao", action="store_true", help="despliega el atlas UV pero conserva el …_ao.webp existente")
a = ap.parse_args(argv)
a.tex = os.path.abspath(a.tex)
a.plants = os.path.abspath(a.plants)
a.out = os.path.abspath(a.out)
T0 = time.time()


def log(*m):
    print(f"[studio {time.time() - T0:6.1f}s]", *m, flush=True)


# --------------------------------------------------------------------------------------
# Acabados: material del modelo -> juego Poly Haven, resolución final del color y ajustes.
# tint multiplica el color (calibración contra los renders oficiales); rough_scale escala la
# rugosidad; normal_strength suaviza relieves que a escala de maqueta se verían exagerados.
# --------------------------------------------------------------------------------------
FINISHES = {
    "Caroni_Concreto_Visto": dict(set="concrete_wall_008", res=2048, tint=(1.0, 0.98, 0.95), rough_scale=1.0, normal_strength=0.6),
    "Caroni_Madera_Teca": dict(set="teak_veneer", res=2048, tint=(1.0, 0.92, 0.84), rough_scale=0.9, normal_strength=0.5),
    # Celosías verticales: en los renders oficiales son listones de madera rojiza lisa (no corten)
    "Caroni_Terracota_Corten": dict(set="teak_veneer", res=2048, tint=(0.95, 0.6, 0.44), rough_scale=0.85, normal_strength=0.4),
    "Caroni_Piedra_Laja_Negra": dict(set="slate_floor", res=1024, tint=(0.72, 0.72, 0.72), rough_scale=1.0, normal_strength=0.7),
    "Caroni_Piedra_Fluted_Blanca": dict(set="marble_01", res=1024, tint=(1.0, 0.99, 0.96), rough_scale=1.0, normal_strength=0.4),
    # Pisos de terraza: concreto pulido gris claro continuo, como en los renders de PB
    "Caroni_Granito_Pisos": dict(set="concrete_floor_worn_001", res=1024, tint=(1.0, 1.0, 1.0), rough_scale=0.7, normal_strength=0.3),
    # Grama: tesela de ~1.2 m (las UV del build son de 3 m) y verde trópico menos amarillo
    "Caroni_Cesped_Jardin": dict(set="leafy_grass", res=1024, tint=(0.52, 0.86, 0.40), rough_scale=1.0, normal_strength=1.0, uv_scale=2.5),
}
# No se hornean ni reciben AO: transparentes o emisivos (el estudio los sustituye por sus shaders)
NO_AO_MATERIALS = ("Caroni_Vidrio_Arquitectonico", "Caroni_Vidrio_Barandas", "Caroni_Vidrio_Ventana_Lateral", "Caroni_Piscina_Agua", "Caroni_Piscina_Luces_LED")

AO_UV = "AO"
AO_IMAGE_NAME = "Caroni_AO_Atlas"


def load_image(path, colorspace, max_res):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    if max(img.size) > max_res:
        img.scale(max_res, max_res)
    return img


def tex_path(set_name, kind):
    p = os.path.join(a.tex, f"{set_name}_{kind}_2k.jpg")
    if not os.path.exists(p):
        raise SystemExit(f"Falta la textura {p}: ejecuta scripts/fetch-polyhaven-textures.mjs")
    return p


# --------------------------------------------------------------------------------------
# 1. Materiales PBR
# --------------------------------------------------------------------------------------
def build_pbr(mat, spec):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial"); out.location = (900, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled"); bsdf.location = (600, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"; uv.location = (-700, 0)

    diff = nt.nodes.new("ShaderNodeTexImage"); diff.location = (-400, 300)
    diff.image = load_image(tex_path(spec["set"], "diff"), "sRGB", spec["res"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0; mix.location = (100, 300)
    mix.inputs[7].default_value = (*spec["tint"], 1.0)  # B (color) del mezclador RGBA
    nt.links.new(diff.outputs["Color"], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    rough = nt.nodes.new("ShaderNodeTexImage"); rough.location = (-400, 0)
    rough.image = load_image(tex_path(spec["set"], "rough"), "Non-Color", min(spec["res"], 1024))
    if abs(spec["rough_scale"] - 1.0) > 1e-3:
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.location = (100, 0)
        mul.inputs[1].default_value = spec["rough_scale"]
        nt.links.new(rough.outputs["Color"], mul.inputs[0])
        nt.links.new(mul.outputs[0], bsdf.inputs["Roughness"])
    else:
        nt.links.new(rough.outputs["Color"], bsdf.inputs["Roughness"])

    nor = nt.nodes.new("ShaderNodeTexImage"); nor.location = (-400, -300)
    nor.image = load_image(tex_path(spec["set"], "nor"), "Non-Color", min(spec["res"], 1024))
    nmap = nt.nodes.new("ShaderNodeNormalMap"); nmap.location = (100, -300)
    nmap.uv_map = "UVMap"; nmap.inputs["Strength"].default_value = spec["normal_strength"]
    nt.links.new(nor.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    vec = uv.outputs["UV"]
    if spec.get("uv_scale", 1.0) != 1.0:
        # Nodo Mapping -> KHR_texture_transform en el glTF (three.js lo aplica)
        mp = nt.nodes.new("ShaderNodeMapping"); mp.location = (-550, 0)
        mp.inputs["Scale"].default_value = (spec["uv_scale"], spec["uv_scale"], 1.0)
        nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])
        vec = mp.outputs["Vector"]
    for t in (diff, rough, nor):
        nt.links.new(vec, t.inputs["Vector"])
    bsdf.inputs["Metallic"].default_value = 0.0
    return bsdf


# Duplicados "Material.001" que dejó la transferencia de referencia: todas las mallas pasan al
# material base, así cada acabado existe una sola vez en el GLB.
remapped = 0
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    for s in o.material_slots:
        if s.material and "." in s.material.name:
            base = bpy.data.materials.get(s.material.name.split(".")[0])
            if base:
                s.material = base
                remapped += 1
log("ranuras de material unificadas:", remapped)

for name, spec in FINISHES.items():
    m = bpy.data.materials.get(name)
    if not m:
        log("aviso: no existe el material", name)
        continue
    build_pbr(m, spec)
    log("PBR", name, "<-", spec["set"])

# Materiales sin juego PBR cuyas texturas del .skp no existen en disco (el exportador glTF
# escribiría texturas vacías y three.js no podría cargar el GLB): pasan a color sólido calibrado.
SOLID_FALLBACK = {
    "Caroni_Carbon_Perfiles": dict(color=(0.045, 0.048, 0.055), metallic=0.8, roughness=0.32),
    "Caroni_Piscina_Agua": dict(color=(0.01, 0.24, 0.33), metallic=0.0, roughness=0.02),
    "Caroni_Vegetacion_Jardineras": dict(color=(0.07, 0.14, 0.05), metallic=0.0, roughness=0.7),
}
for m in bpy.data.materials:
    if not m.use_nodes or m.name in FINISHES:
        continue
    nt = m.node_tree
    broken = [n for n in nt.nodes if n.type == "TEX_IMAGE" and (not n.image or not n.image.has_data and not os.path.exists(bpy.path.abspath(n.image.filepath)))]
    if not broken:
        continue
    for n in broken:
        nt.nodes.remove(n)
    for n in [n for n in nt.nodes if n.type in ("BUMP", "NORMAL_MAP") and not n.inputs[-1].is_linked and not any(i.is_linked for i in n.inputs if i.name in ("Height", "Color"))]:
        nt.nodes.remove(n)
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    fb = SOLID_FALLBACK.get(m.name.split(".")[0])
    if bsdf and fb:
        bsdf.inputs["Base Color"].default_value = (*fb["color"], 1.0)
        bsdf.inputs["Metallic"].default_value = fb["metallic"]
        bsdf.inputs["Roughness"].default_value = fb["roughness"]
    log("texturas faltantes retiradas en", m.name, f"({len(broken)})")

# --------------------------------------------------------------------------------------
# 1a. Piscinas: las DOS piscinas de los jardines de planta baja (Sur y Norte) completas
#     El .blend del build solo trae la lámina de agua de la Sur; la Norte no existe (se ve un
#     hueco hasta el sótano) y "Grupo#53" pinta de agua el tanque subterráneo a +0.30 bajo la
#     terraza. El GLB de producción (residencias_caroni_model.glb) tiene ambas piscinas validadas
#     (agua, vaso de mosaico, borde de piedra y luces LED): se trasplantan tal cual a su unidad.
# --------------------------------------------------------------------------------------
POOL_SOURCE = os.path.abspath(a.pool_source)
POOL_KEYS = ("Piscina_Agua", "Piscina_Mosaico", "Piscina_Borde", "Piscina_Luces_LED", "Piscina_Deck_Teca")
removed_water = [o.name for o in bpy.data.objects if o.type == "MESH" and o.name.endswith("_Caroni_Piscina_Agua")]
for name in removed_water:
    bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
log("láminas de agua del build retiradas:", removed_water)

before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=POOL_SOURCE)
imported = [o for o in bpy.data.objects if o not in before]
water_mat = bpy.data.materials.get("Caroni_Piscina_Agua") or bpy.data.materials.new("Caroni_Piscina_Agua")
pool_objs = []
for o in imported:
    if o.type != "MESH" or not any(k in o.name for k in POOL_KEYS):
        continue
    unit = o.name.split("_Caroni_")[0]  # PB_Norte / PB_Sur
    if unit not in ("PB_Norte", "PB_Sur"):
        continue
    world = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = world
    target_root = bpy.data.objects.get(unit)
    if target_root:
        o.parent = target_root
        o.matrix_parent_inverse = target_root.matrix_world.inverted()
        o.matrix_world = world
    o.name = o.name.split(".")[0]
    if "Piscina_Agua" in o.name:
        o.data.materials.clear()
        o.data.materials.append(water_mat)
    pool_objs.append(o)
for o in imported:
    if o not in pool_objs:
        bpy.data.objects.remove(o, do_unlink=True)
# Materiales importados duplicados ("….001") de mosaico/borde/LED: se conservan con su textura
log("piscinas trasplantadas desde producción:", sorted(o.name for o in pool_objs))

# --------------------------------------------------------------------------------------
# 1b. Vegetación de jardineras: plantas reales instanciadas sobre la tierra
#     Las "bolas" de maqueta se retiran; sobre la tierra de cada terraza se siembran arbustos
#     bajos (sorrel, 11 variantes) y, en el borde exterior, helechos inclinados hacia afuera que
#     caen sobre la fachada (fern_02, 4 variantes). Todas comparten malla por variante y se
#     exportan con EXT_mesh_gpu_instancing: el navegador las dibuja en muy pocas llamadas.
# --------------------------------------------------------------------------------------
import bmesh, random, math
import mathutils.geometry
from mathutils import Vector, Matrix, Euler

VEG_MAT = "Caroni_Vegetacion_Jardineras"
PLANT_PREFIX = "Planta_"
PLANTS = {
    "shrub": dict(asset="shrub_sorrel_01", height=(0.42, 0.62), decimate=1.0),
    "fern": dict(asset="fern_02", height=(0.95, 1.3), decimate=0.4),
}
SOIL_COLOR = (0.055, 0.042, 0.03)


def import_plant_variants(key, spec):
    path = os.path.join(a.plants, spec["asset"], spec["asset"] + ".gltf")
    if not os.path.exists(path):
        raise SystemExit(f"Falta {path}: ejecuta scripts/fetch-polyhaven-textures.mjs")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    variants = []
    for o in new:
        if o.type != "MESH":
            continue
        o.data.transform(o.matrix_world)  # bakea escala/rotación del glTF importado (Y-up ya convertido)
        me = o.data
        if spec["decimate"] < 1.0:
            bm = bmesh.new(); bm.from_mesh(me)
            bm.to_mesh(me); bm.free()
            mod = o.modifiers.new("dec", "DECIMATE"); mod.ratio = spec["decimate"]
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        zs = [v.co.z for v in me.vertices]
        xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]
        me.transform(Matrix.Translation(Vector((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs)))))
        me.name = f"{PLANT_PREFIX}{key}_{len(variants)}"
        for mat in me.materials:
            if mat:
                # Las hojas son geometría recortada (la textura no trae alfa): opacas y a dos caras
                try:
                    mat.surface_render_method = "DITHERED"
                except Exception:
                    pass
                mat.use_backface_culling = False
        variants.append((me, max(zs) - min(zs)))
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    log(f"plantas {key}: {len(variants)} variantes ·", [len(m.polygons) for m, _ in variants])
    return variants


def soil_and_edges(o):
    """Deja solo la tierra (cara plana superior más extensa) y devuelve triángulos y bordes en mundo."""
    mw = o.matrix_world
    me = o.data
    vidx = [i for i, s in enumerate(o.material_slots) if s.material and s.material.name.startswith(VEG_MAT)]
    hist = {}
    for p in me.polygons:
        if p.material_index in vidx and (mw.to_3x3() @ p.normal).normalized().z > 0.97:
            z = round((mw @ p.center).z, 1)
            hist[z] = hist.get(z, 0) + p.area
    if not hist:
        return [], []
    soil_z = max(hist, key=hist.get)
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    drop = []
    for f in bm.faces:
        if f.material_index not in vidx:
            continue
        nz = (mw.to_3x3() @ f.normal).normalized().z
        if not (nz > 0.97 and abs((mw @ f.calc_center_median()).z - soil_z) < 0.08):
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context="FACES")
    soil = [f for f in bm.faces if f.material_index in vidx]
    tris, edges = [], []
    for f in soil:
        vs = [mw @ v.co for v in f.verts]
        for i in range(1, len(vs) - 1):
            tris.append((vs[0], vs[i], vs[i + 1]))
        for e in f.edges:
            if sum(1 for lf in e.link_faces if lf.material_index in vidx) == 1:
                edges.append((mw @ e.verts[0].co, mw @ e.verts[1].co))
    bm.to_mesh(me); bm.free()
    return tris, edges


def sample_area(tris, spacing, rng, taken):
    """Muestreo por área con distancia mínima (rejilla hash), determinista."""
    areas = [((b - a_) .cross(c - a_)).length / 2 for a_, b, c in tris]
    total = sum(areas)
    pts = []
    tries = int(total / (spacing * spacing) * 6) + 10
    cell = spacing
    for _ in range(tries):
        r = rng.random() * total
        for (a_, b, c), ar in zip(tris, areas):
            r -= ar
            if r <= 0:
                break
        u, v = rng.random(), rng.random()
        if u + v > 1:
            u, v = 1 - u, 1 - v
        p = a_ + (b - a_) * u + (c - a_) * v
        key = (int(p.x // cell), int(p.y // cell))
        near = [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for q in taken.get((key[0] + dx, key[1] + dy), [])]
        if any((q - p).length < spacing for q in near):
            continue
        taken.setdefault(key, []).append(p)
        pts.append(p)
    return pts


plant_count = {"shrub": 0, "fern": 0}
if not a.no_vegetation:
    variants = {k: import_plant_variants(k, s) for k, s in PLANTS.items()}
    all_mesh = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bb = [o.matrix_world @ Vector(c) for o in all_mesh for c in o.bound_box]
    center = Vector(((min(v.x for v in bb) + max(v.x for v in bb)) / 2, (min(v.y for v in bb) + max(v.y for v in bb)) / 2, 0))
    for o in [o for o in all_mesh if any(s.material and s.material.name.startswith(VEG_MAT) for s in o.material_slots)]:
        tris, edges = soil_and_edges(o)
        area = sum(((b - a_).cross(c - a_)).length / 2 for a_, b, c in tris)
        if area < 2.0:
            continue
        rng = random.Random(f"caroni-veg-{o.name}")
        parent = o.parent
        taken = {}

        def place(kind, pos, yaw, tilt=0.0, tilt_axis=None):
            me, h = rng.choice(variants[kind])
            lo_h, hi_h = PLANTS[kind]["height"]
            s = rng.uniform(lo_h, hi_h) / max(h, 1e-3)
            inst = bpy.data.objects.new(f"{PLANT_PREFIX}{kind}", me)
            rot = Matrix.Rotation(yaw, 4, "Z")
            if tilt and tilt_axis is not None:
                rot = Matrix.Rotation(tilt, 4, tilt_axis) @ rot
            world = Matrix.Translation(pos) @ rot @ Matrix.Scale(s, 4)
            bpy.context.scene.collection.objects.link(inst)
            if parent:
                inst.parent = parent
                inst.matrix_parent_inverse = parent.matrix_world.inverted()
            inst.matrix_world = world
            plant_count[kind] += 1

        # Borde exterior: helechos inclinados hacia afuera cada ~1.0 m (caen sobre la fachada)
        edge_taken = {}
        for p0, p1 in edges:
            seg = p1 - p0
            L = seg.length
            if L < 0.2:
                continue
            mid = (p0 + p1) / 2
            out = Vector((seg.y, -seg.x, 0)).normalized()
            if out.dot(Vector((mid.x - center.x, mid.y - center.y, 0))) < 0:
                out = -out
            if out.dot(Vector((mid.x - center.x, mid.y - center.y, 0)).normalized()) < 0.25:
                continue  # borde interior (contra la fachada): sin cascada
            n = max(1, int(L / 0.7))
            for i in range(n):
                t = (i + 0.5) / n
                pos = p0 + seg * t - out * 0.16
                key = (int(pos.x // 0.7), int(pos.y // 0.7))
                near = [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for q in edge_taken.get((key[0] + dx, key[1] + dy), [])]
                if any((q - pos).length < 0.7 for q in near):
                    continue
                edge_taken.setdefault(key, []).append(pos)
                taken.setdefault((int(pos.x // 1.35), int(pos.y // 1.35)), []).append(pos)
                axis = Vector((out.y, -out.x, 0)).normalized()
                yaw = math.atan2(out.y, out.x) + rng.uniform(-0.5, 0.5)
                place("fern", pos, yaw, tilt=-rng.uniform(0.75, 1.05), tilt_axis=axis)
        # Interior: helechos espaciados y arbustos bajos llenando la tierra
        for p in sample_area(tris, 1.35, rng, taken):
            place("fern", p, rng.uniform(0, math.tau))
        for p in sample_area(tris, 0.45, rng, taken):
            place("shrub", p, rng.uniform(0, math.tau))
        # Tierra oscura bajo las plantas
    soil_mat = bpy.data.materials.get(VEG_MAT)
    if soil_mat and soil_mat.use_nodes:
        b = next((n for n in soil_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b:
            b.inputs["Base Color"].default_value = (*SOIL_COLOR, 1.0)
            b.inputs["Roughness"].default_value = 0.95
    tri_total = sum(len(m.polygons) * plant_count[k] / max(1, len(variants[k])) for k in variants for m, _ in variants[k])
    log("vegetación:", plant_count, f"· ~{int(tri_total):,} triángulos instanciados")

# --------------------------------------------------------------------------------------
# 1c. Vanos de ventanas: las ventanas de las fachadas laterales (la del Ávila y la opuesta)
#     llegan del .skp como un vidrio de baranda pegado 2–12 cm delante del muro de concreto
#     MACIZO: no hay abertura, el vidrio se lee como un parche azul sobre la pared. Aquí se abre
#     el vano en el muro (cara exterior e interior), se cierran los derrames con concreto y el
#     vidrio pasa a Vidrio_Arquitectonico, igual que los ventanales de las terrazas.
#     La franja vertical que cae sobre piedra laja (no es ventana) solo cambia de vidrio.
# --------------------------------------------------------------------------------------
GLASS_RAIL = "Caroni_Vidrio_Barandas"
GLASS_MAIN = "Caroni_Vidrio_Arquitectonico"
WALL_OBJECT = "Estructura_Core_Caroni_Concreto_Visto"


def glass_panes(o, mat_name):
    """Islas coplanares de un material en la malla, en coordenadas de mundo."""
    slots = [s.material.name if s.material else "" for s in o.material_slots]
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    mw, seen, panes = o.matrix_world, set(), []
    for f in bm.faces:
        if f.index in seen or slots[f.material_index] != mat_name:
            continue
        isl, stack = [], [f]
        seen.add(f.index)
        while stack:
            g = stack.pop(); isl.append(g.index)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index == f.material_index and h.normal.dot(f.normal) > 0.99:
                        seen.add(h.index); stack.append(h)
        n = (mw.to_3x3() @ f.normal).normalized()
        if abs(n.z) > 0.2:
            continue
        n.z = 0; n.normalize()
        pts = [mw @ v.co for i in isl for v in bm.faces[i].verts]
        panes.append(dict(faces=isl, n=n, pts=pts))
    bm.free()
    return panes


def wall_hit_through(dg, origin, d, max_d):
    """Como wall_hit, pero atraviesa los marcos (Carbon): el parteluz del centro de una ventana
    tapaba el muro y la ventana quedaba sin abrir."""
    travelled = 0.0
    o = origin.copy()
    while travelled < max_d:
        h = wall_hit(dg, o, d, max_d - travelled)
        if not h:
            return None
        if "Carbon" in h["mat"]:
            step = (h["loc"] - o).length + 0.002
            travelled += step
            o = h["loc"] + d * 0.002
            continue
        return h
    return None


def wall_hit(dg, origin, d, max_d):
    ok, loc, nor, idx, ob, _ = bpy.context.scene.ray_cast(dg, origin, d, distance=max_d)
    if not ok:
        return None
    m = ob.material_slots[ob.data.polygons[idx].material_index].material if ob.material_slots else None
    return dict(loc=loc, nor=nor, ob=ob, mat=m.name if m else "")


CLAD_MAT = "Caroni_Panel_Piedra_Clara"
CLAD_TILE_M = 2.4      # la textura cubre 2,40 × 2,40 m
CLAD_ROW_M = 0.40      # juntas horizontales
CLAD_LEN_M = 1.20      # largo de panel (juntas verticales alternas)
CLAD_JOINT_M = 0.020   # junta de sombra (legible a distancia de maqueta)


def build_cladding_material(px=1024):
    """Paneles de piedra clara generados (color + normal), mosaico perfecto de 2,40 m."""
    import numpy as np
    rng = np.random.default_rng(7)
    m_per_px = CLAD_TILE_M / px
    yy, xx = np.mgrid[0:px, 0:px].astype(np.float32) * m_per_px
    row = np.floor(yy / CLAD_ROW_M).astype(int)
    shift = (row % 2) * (CLAD_LEN_M / 2)
    col = np.floor(((xx + shift) % CLAD_TILE_M) / CLAD_LEN_M).astype(int)
    n_rows, n_cols = int(round(CLAD_TILE_M / CLAD_ROW_M)), int(round(CLAD_TILE_M / CLAD_LEN_M))
    tone = rng.normal(0.0, 0.045, (n_rows, n_cols)).astype(np.float32)
    # distancia a la junta más cercana (horizontal y vertical)
    dy = np.minimum(yy % CLAD_ROW_M, CLAD_ROW_M - yy % CLAD_ROW_M)
    xs = (xx + shift) % CLAD_LEN_M
    dx = np.minimum(xs, CLAD_LEN_M - xs)
    d = np.minimum(dx, dy)
    # junta horizontal marcada (sombra del canto); la vertical apenas se lee, como en los renders
    jh = np.clip(1.0 - (dy - CLAD_JOINT_M / 2) / m_per_px, 0.0, 1.0)
    jv = np.clip(1.0 - (dx - CLAD_JOINT_M / 2) / m_per_px, 0.0, 1.0)
    joint = np.maximum(jh, jv)
    # grano de piedra real: luminancia del mármol Poly Haven, a bajo contraste y con mosaico
    stone = load_image(tex_path("marble_01", "diff"), "sRGB", px)
    sp = np.empty(px * px * 4, np.float32); stone.pixels.foreach_get(sp)
    lum = sp.reshape(px, px, 4)[..., :3].mean(axis=2)
    grain = (lum / max(1e-4, lum.mean()) - 1.0) * 0.22
    streak = 0.01 * np.sin(yy * 29.0 + np.sin(xx * 2.3) * 1.9)
    base = np.array([0.6, 0.64, 0.7], np.float32)  # gris piedra claro, frío para compensar el sol cálido del estudio
    v = 1.0 + tone[row % n_rows, col % n_cols] * 1.6 + grain + streak
    rgb = base[None, None, :] * v[..., None]
    shade = (jh * 0.62 + jv * 0.3)[..., None]
    rgb = rgb * (1 - shade)
    img = bpy.data.images.new(CLAD_MAT + "_color", px, px, alpha=False)
    img.colorspace_settings.name = "sRGB"
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(np.clip(rgb, 0, None), 1 / 2.4) - 0.055)
    img.pixels.foreach_set(np.dstack([np.clip(srgb, 0, 1), np.ones((px, px), np.float32)]).ravel().astype(np.float32))
    img.pack()
    # normal: la junta es una ranura (altura 0) entre panelones planos (altura 1)
    h = 1.0 - joint
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nz = np.ones_like(h)
    nrm = np.dstack([-gx * 1.6, -gy * 1.6, nz])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    nimg = bpy.data.images.new(CLAD_MAT + "_normal", px, px, alpha=False)
    nimg.colorspace_settings.name = "Non-Color"
    nimg.pixels.foreach_set(np.dstack([nrm * 0.5 + 0.5, np.ones((px, px), np.float32)]).ravel().astype(np.float32))
    nimg.pack()

    mat = bpy.data.materials.get(CLAD_MAT) or bpy.data.materials.new(CLAD_MAT)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img
    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = nimg
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 1.0
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


wall = bpy.data.objects.get(WALL_OBJECT)
main_glass = bpy.data.materials.get(GLASS_MAIN)
# Z2/Z3 · vidrio propio para las ventanas de las fachadas laterales (el estudio lo pinta oscuro y
# reflectante como en los renders; los ventanales de terraza conservan Vidrio_Arquitectonico)
lateral_glass = None
if main_glass:
    lateral_glass = bpy.data.materials.get("Caroni_Vidrio_Ventana_Lateral") or main_glass.copy()
    lateral_glass.name = "Caroni_Vidrio_Ventana_Lateral"
if wall and main_glass:
    dg = bpy.context.evaluated_depsgraph_get()
    cuts, recolored, spandrels = [], 0, 0
    other_cuts = []  # vanos en piezas distintas del muro principal (p. ej. piedra laja)
    band_strips = []  # franjas de varios pisos de la banda negra (vidrio -> antracita)
    # Banda antracita mate (no metálica): con el material de perfiles (metal) reflejaba el cielo azul
    dark_mat = bpy.data.materials.get("Caroni_Antracita_Franjas") or bpy.data.materials.new("Caroni_Antracita_Franjas")
    dark_mat.use_nodes = True
    _b = next((n for n in dark_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if _b:
        _b.inputs["Base Color"].default_value = (0.035, 0.037, 0.042, 1.0)
        _b.inputs["Metallic"].default_value = 0.0
        _b.inputs["Roughness"].default_value = 0.62

    def set_pane_material(o, p, mat):
        if mat.name not in [s.material.name for s in o.material_slots if s.material]:
            o.data.materials.append(mat)
        mi = [s.material.name if s.material else "" for s in o.material_slots].index(mat.name)
        for fi in p["faces"]:
            o.data.polygons[fi].material_index = mi

    glass_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"
                  and any(s.material and s.material.name in (GLASS_RAIL, GLASS_MAIN) for s in o.material_slots)]
    for o in glass_objs:
        for p in [dict(q, rail=True) for q in glass_panes(o, GLASS_RAIL)] + [dict(q, rail=False) for q in glass_panes(o, GLASS_MAIN)]:
            c = sum(p["pts"], Vector()) / len(p["pts"])
            zs_ = [q.z for q in p["pts"]]
            t_ = Vector((0, 0, 1)).cross(p["n"]).normalized()
            ts_ = [(q - c).dot(t_) for q in p["pts"]]
            width, height = max(ts_) - min(ts_), max(zs_) - min(zs_)
            if not p["rail"] and (width < 0.3 or height < 0.5):
                continue  # junquillos y cantos de vidrio
            if p["rail"] and height < 1.2:
                continue  # barandas de balcón (~0,9 m) delante de la jardinera: no son ventanas
            hit = None
            # varios puntos del vidrio (el centro puede caer sobre el parteluz del marco)
            # (solo vidrios de baranda/ventana lateral; los ventanales conservan el rayo central)
            probes = [c] + ([q * 0.6 + c * 0.4 for q in p["pts"][:4]] if p["rail"] else [])
            for d in (p["n"], -p["n"]):
                for pr in probes:
                    h = (wall_hit_through if p["rail"] else wall_hit)(dg, pr + d * 0.005, d, 0.45)
                    if h and abs(h["nor"].dot(d)) > 0.9 and ("Concreto" in h["mat"] or "Laja" in h["mat"]):
                        hit = (d, h)
                        break
                if hit:
                    break
            if not hit:
                continue  # ventana real: detrás ya hay interior
            d, h = hit
            if not p["rail"] and (height > 6.0 or h["ob"].name != WALL_OBJECT):
                # Franjas de ventanal (vidrio arquitectónico) de varios pisos sobre muro o laja: banda
                # antracita opaca, como en los renders.
                if dark_mat:
                    set_pane_material(o, p, dark_mat)
                    spandrels += 1
                continue
            if h["ob"].name != WALL_OBJECT:
                # Vidrios sobre piedra laja u otro muro. Las franjas de varios pisos son la BANDA NEGRA
                # de la fachada: quedan antracita y solo se abren las ventanas que el modelo trae
                # enmarcadas (más abajo). Los vidrios de un piso se abren como cualquier ventana.
                tall_strip = height > 6.0
                set_pane_material(o, p, dark_mat if tall_strip else lateral_glass)
                recolored += 0 if tall_strip else 1
                t = Vector((0, 0, 1)).cross(d).normalized()
                ts = [(q - c).dot(t) for q in p["pts"]]
                zs = [q.z for q in p["pts"]]
                front = (h["loc"] - c).dot(d)
                bh = wall_hit(dg, h["loc"] + d * 0.005, d, 0.9)
                back = (bh["loc"] - c).dot(d) if bh and bh["ob"] == h["ob"] and abs(bh["nor"].dot(d)) > 0.95 else front + 0.12
                kk = dict(c=c, d=d, t=t, t0=min(ts), t1=max(ts), z0=min(zs), z1=max(zs), s0=front, s1=back)
                (band_strips.append((o, kk)) if tall_strip else other_cuts.append((h["ob"], kk)))
                continue
            set_pane_material(o, p, lateral_glass)  # el vidrio de baranda pasa a vidrio de ventana lateral
            recolored += 1
            t = Vector((0, 0, 1)).cross(d).normalized()
            ts = [(q - c).dot(t) for q in p["pts"]]
            zs = [q.z for q in p["pts"]]
            front = (h["loc"] - c).dot(d)
            back_hit = wall_hit(dg, h["loc"] + d * 0.005, d, 0.9)
            back = (back_hit["loc"] - c).dot(d) if back_hit and back_hit["ob"] == wall and abs(back_hit["nor"].dot(d)) > 0.95 else front + 0.25
            cuts.append(dict(c=c, d=d, t=t, t0=min(ts), t1=max(ts), z0=min(zs), z1=max(zs), s0=front, s1=back))

    # Segunda lámina: las ventanas tienen dos vidrios paralelos. Solo el que toca el muro pasó a
    # vidrio lateral; el de delante (baranda, claro) quedaba encima. Se convierte todo vidrio de
    # baranda pegado (< 30 cm) a un vidrio lateral. Solo cambia el material, no la geometría.
    if lateral_glass:
        dg = bpy.context.evaluated_depsgraph_get()
        layered = 0
        for o in glass_objs:
            for p in glass_panes(o, GLASS_RAIL):
                c = sum(p["pts"], Vector()) / len(p["pts"])
                for d in (p["n"], -p["n"]):
                    h = wall_hit(dg, c + d * 0.003, d, 0.3)
                    if h and h["mat"] == lateral_glass.name:
                        set_pane_material(o, p, lateral_glass)
                        layered += 1
                        break
        log(f"segundas láminas de vidrio pasadas a vidrio lateral: {layered}")

    def open_in_object(obj, k, tol=0.004, reveals=True):
        """Abre el vano k (coordenadas de mundo) en una pieza cualquiera, con sus derrames."""
        b2 = bmesh.new(); b2.from_mesh(obj.data); m2 = obj.matrix_world; b2.transform(m2)
        def in_slab2(f):
            if abs(f.normal.dot(k["d"])) < 0.97:
                return False
            s_ = (f.calc_center_median() - k["c"]).dot(k["d"])
            return k["s0"] - 0.03 <= s_ <= k["s1"] + 0.03
        def overlaps2(f):
            ts_ = [(v.co - k["c"]).dot(k["t"]) for v in f.verts]; zs_ = [v.co.z for v in f.verts]
            return max(ts_) > k["t0"] and min(ts_) < k["t1"] and max(zs_) > k["z0"] and min(zs_) < k["z1"]
        for co, no in ((k["c"] + k["t"] * k["t0"], k["t"]), (k["c"] + k["t"] * k["t1"], k["t"]),
                       (Vector((0, 0, k["z0"])), Vector((0, 0, 1))), (Vector((0, 0, k["z1"])), Vector((0, 0, 1)))):
            fs = [f for f in b2.faces if in_slab2(f) and overlaps2(f)]
            if not fs:
                break
            bmesh.ops.bisect_plane(b2, geom=fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts}), plane_co=co, plane_no=no, dist=0.0005)
        def inside2(f):
            return all(k["t0"] - tol <= (v.co - k["c"]).dot(k["t"]) <= k["t1"] + tol and k["z0"] - tol <= v.co.z <= k["z1"] + tol for v in f.verts)
        gone = [f for f in b2.faces if in_slab2(f) and inside2(f)]
        bmesh.ops.delete(b2, geom=gone, context="FACES_ONLY")
        corners = [(k["t0"], k["z0"]), (k["t1"], k["z0"]), (k["t1"], k["z1"]), (k["t0"], k["z1"])]
        def pt2(tz, s_):
            q = k["c"] + k["t"] * tz[0] + k["d"] * s_; q.z = tz[1]; return q
        for i in range(4 if reveals else 0):
            a0, a1 = corners[i], corners[(i + 1) % 4]
            b2.faces.new([b2.verts.new(pt2(a0, k["s0"])), b2.verts.new(pt2(a1, k["s0"])), b2.verts.new(pt2(a1, k["s1"])), b2.verts.new(pt2(a0, k["s1"]))])
        b2.transform(m2.inverted()); b2.normal_update(); b2.to_mesh(obj.data); b2.free(); obj.data.update()
        return len(gone)

    for obj, k in other_cuts:
        open_in_object(obj, k)
    if other_cuts:
        log(f"vanos abiertos en piedra laja u otras piezas: {len(other_cuts)}")

    # Banda negra junto a las celosías (Z2). El .skp la modela como dos franjas de vidrio de varios
    # pisos (PB y PH) con marcos de perfilería por piso, y un tramo macizo de concreto + laja en los
    # niveles 1 y 2. Resultado: banda antracita de arriba abajo; ventanas transparentes solo dentro de
    # los marcos originales (PB y PH); el tramo macizo se cierra en antracita, sin ventanas.
    FRAMED_ROWS = [(5.0, 7.7), (8.6, 11.35), (20.8, 23.55), (24.6, 27.4)]  # marcos del .skp en la banda
    wall_like = [ob_ for ob_ in bpy.context.scene.objects if ob_.type == "MESH" and not ob_.name.startswith(PLANT_PREFIX)
                 and any(s_.material and ("Concreto" in s_.material.name or "Laja" in s_.material.name) for s_ in ob_.material_slots)]

    def band_quad(name, mat, k, z0, z1):
        me_ = bpy.data.meshes.new(name); b_ = bmesh.new()
        def gp(tv, zv):
            q = k["c"] + k["t"] * tv; q.z = zv; return q
        fq = b_.faces.new([b_.verts.new(gp(k["t0"], z0)), b_.verts.new(gp(k["t1"], z0)), b_.verts.new(gp(k["t1"], z1)), b_.verts.new(gp(k["t0"], z1))])
        fq.normal_update()
        if fq.normal.dot(-k["d"]) < 0:  # d apunta hacia el muro: la cara debe mirar hacia afuera
            fq.normal_flip()
        b_.to_mesh(me_); b_.free()
        ob_ = bpy.data.objects.new(name, me_); me_.materials.append(mat)
        bpy.context.scene.collection.objects.link(ob_)
        if wall.parent:
            ob_.parent = wall.parent
            ob_.matrix_parent_inverse = wall.parent.matrix_world.inverted()

    frame_mat = next((m for m in bpy.data.materials if "Carbon_Perfiles" in m.name), None)

    def band_frame(k, z0, z1, w=0.06, depth=0.05):
        """Marco negro (perfil de 6 cm, 5 cm de fondo) alrededor de una ventana de la banda, igual
        que la perfilería de las demás ventanas: sin él el vidrio suelto se lee como un hueco."""
        if not frame_mat:
            return
        me_ = bpy.data.meshes.new("Estructura_Core_Caroni_Carbon_Perfiles_Banda"); b_ = bmesh.new()
        out = -k["d"]
        def gp(tv, zv, dv):
            q = k["c"] + k["t"] * tv + out * dv; q.z = zv; return q
        t0, t1 = k["t0"], k["t1"]
        bars = [(t0, t0 + w, z0, z1), (t1 - w, t1, z0, z1), (t0, t1, z0, z0 + w), (t0, t1, z1 - w, z1)]
        for a0, a1, c0, c1 in bars:
            vs = [[b_.verts.new(gp(tv, zv, dv)) for tv, zv in ((a0, c0), (a1, c0), (a1, c1), (a0, c1))] for dv in (0.0, depth)]
            fr, bk = vs[1], vs[0]
            b_.faces.new(fr)
            for j in range(4):
                b_.faces.new([bk[j], bk[(j + 1) % 4], fr[(j + 1) % 4], fr[j]])
        bmesh.ops.recalc_face_normals(b_, faces=b_.faces[:])
        b_.to_mesh(me_); b_.free()
        ob_ = bpy.data.objects.new(me_.name, me_); me_.materials.append(frame_mat)
        bpy.context.scene.collection.objects.link(ob_)
        if wall.parent:
            ob_.parent = wall.parent
            ob_.matrix_parent_inverse = wall.parent.matrix_world.inverted()

    columns = []
    for o_, k in band_strips:
        col = next((cl for cl in columns if abs(cl["k"]["t0"] - k["t0"]) < 0.15 and ((k["c"] - cl["k"]["c"]).dot(k["d"])) ** 2 < 0.01), None)
        if col:
            col["strips"].append((o_, k))
        else:
            columns.append(dict(k=k, strips=[(o_, k)]))
    band_gaps = band_windows = 0
    for col in columns:
        k = col["k"]
        zlo = min(kk["z0"] for _o, kk in col["strips"]); zhi = max(kk["z1"] for _o, kk in col["strips"])
        covered = sorted((kk["z0"], kk["z1"]) for _o, kk in col["strips"])
        # ventanas originales: filas enmarcadas que caen dentro de una franja de vidrio
        rows = [(max(a_, sz0), min(b_, sz1)) for a_, b_ in FRAMED_ROWS for sz0, sz1 in covered
                if min(b_, sz1) - max(a_, sz0) > 1.5]
        for r0, r1 in rows:
            wk = dict(k, z0=r0, z1=r1, s0=k["s0"] - 0.12, s1=k["s0"] + 0.45)
            first = True
            for obj in wall_like:
                if open_in_object(obj, wk, reveals=first):
                    first = False
            for o_, sk in col["strips"]:
                if sk["z0"] < r1 and sk["z1"] > r0:
                    open_in_object(o_, dict(sk, z0=r0, z1=r1, s0=0.0, s1=0.0), reveals=False)
            band_quad("Estructura_Core_Caroni_Vidrio_Ventana_Lateral_Banda", lateral_glass, k, r0, r1)
            band_frame(k, r0, r1)
            band_windows += 1
        # tramo macizo entre franjas: pared negra
        gaps, z = [], zlo
        for a_, b_ in covered:
            if a_ > z + 0.05:
                gaps.append((z, a_))
            z = max(z, b_)
        for g0, g1 in gaps:
            wk = dict(k, z0=g0, z1=g1, s0=k["s0"] - 0.12, s1=k["s0"] + 0.45)
            first = True
            for obj in wall_like:
                if open_in_object(obj, wk, reveals=first):
                    first = False
            band_quad("Estructura_Core_Caroni_Antracita_Banda", dark_mat, k, g0, g1)
            band_gaps += 1
    if columns:
        log(f"banda negra: {len(columns)} columna(s) · ventanas originales: {band_windows} · tramos negros: {band_gaps}")

    bm = bmesh.new(); bm.from_mesh(wall.data)
    mw = wall.matrix_world
    bm.transform(mw)
    TOL = 0.004
    # Marca de "paño con ventanas": solo las caras del muro que contienen un vano reciben el
    # revestimiento; columnas y pilastras coplanares (sin ventanas) siguen en concreto visto.
    # La marca es un atributo de cara, así que pasa a los trozos que deja el corte.
    pano = bm.faces.layers.int.get("caroni_pano") or bm.faces.layers.int.new("caroni_pano")
    for k in cuts:
        def in_slab(f):
            if abs(f.normal.dot(k["d"])) < 0.97:
                return False
            s = (f.calc_center_median() - k["c"]).dot(k["d"])
            return k["s0"] - 0.03 <= s <= k["s1"] + 0.03

        def overlaps(f):
            ts = [(v.co - k["c"]).dot(k["t"]) for v in f.verts]
            zs = [v.co.z for v in f.verts]
            return max(ts) > k["t0"] and min(ts) < k["t1"] and max(zs) > k["z0"] and min(zs) < k["z1"]

        for co, no in ((k["c"] + k["t"] * k["t0"], k["t"]), (k["c"] + k["t"] * k["t1"], k["t"]),
                       (Vector((0, 0, k["z0"])), Vector((0, 0, 1))), (Vector((0, 0, k["z1"])), Vector((0, 0, 1)))):
            faces = [f for f in bm.faces if in_slab(f) and overlaps(f)]
            if not faces:
                break
            for f in faces:
                if f.normal.dot(-k["d"]) > 0.97:
                    f[pano] = 1
            edges = list({e for f in faces for e in f.edges})
            verts = list({v for f in faces for v in f.verts})
            bmesh.ops.bisect_plane(bm, geom=faces + edges + verts, plane_co=co, plane_no=no, dist=0.0005)

        def inside(f):
            for v in f.verts:
                tv = (v.co - k["c"]).dot(k["t"])
                if not (k["t0"] - TOL <= tv <= k["t1"] + TOL and k["z0"] - TOL <= v.co.z <= k["z1"] + TOL):
                    return False
            return True

        doomed = [f for f in bm.faces if in_slab(f) and inside(f)]
        bmesh.ops.delete(bm, geom=doomed, context="FACES_ONLY")
        # derrames: cuatro caras que cierran el espesor del muro alrededor del vano
        corners = [(k["t0"], k["z0"]), (k["t1"], k["z0"]), (k["t1"], k["z1"]), (k["t0"], k["z1"])]
        def pt(tz, s):
            q = k["c"] + k["t"] * tz[0] + k["d"] * s
            q.z = tz[1]
            return q
        for i in range(4):
            a0, a1 = corners[i], corners[(i + 1) % 4]
            vs = [bm.verts.new(pt(a0, k["s0"])), bm.verts.new(pt(a1, k["s0"])), bm.verts.new(pt(a1, k["s1"])), bm.verts.new(pt(a0, k["s1"]))]
            reveal = bm.faces.new(vs)
            reveal[pano] = 2  # derrame (atributo: las operaciones bmesh borran .tag)

    # ----------------------------------------------------------------------------------
    # Revestimiento de las fachadas laterales: en los renders (costado de entrada y costado
    # izquierdo) el paño entre el marco de concreto lleva paneles de piedra gris claro con
    # juntas horizontales cada 0,40 m y verticales alternas cada 1,20 m. El marco (más
    # saliente) sigue en concreto visto. Paño = caras paralelas a la fachada en el plano de
    # las ventanas (±6 cm); se reproyectan sus UV en metros (u a lo largo, v en altura).
    # ----------------------------------------------------------------------------------
    pmi = None
    if a.clad_side_facades:
        panel_mat = build_cladding_material()
        if panel_mat.name not in [s.material.name for s in wall.material_slots if s.material]:
            wall.data.materials.append(panel_mat)
        pmi = [s.material.name if s.material else "" for s in wall.material_slots].index(panel_mat.name)
    # Las fachadas laterales son escalonadas (paños a distinta profundidad y ligeramente
    # girados): una cara se reviste si está en el plano exterior del muro de ALGUNA ventana.
    wall_planes = {}
    for k in cuts:
        p = k["c"] + k["d"] * k["s0"]
        key = (round(k["d"].x, 2), round(k["d"].y, 2), round(p.dot(k["d"]), 2))
        wall_planes[key] = (p, k["d"])
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.active
    clad, area = 0, 0.0
    for f in bm.faces:
        if f[pano] != 2:
            if pmi is None or not f[pano]:
                continue  # columnas, pilastras y marcos: concreto visto, como en los renders
            cen = f.calc_center_median()
            if not any(f.normal.dot(-d) > 0.995 and abs((cen - p).dot(d)) < 0.04 for p, d in wall_planes.values()):
                continue
        tile = CLAD_TILE_M if pmi is not None else 3.0  # derrames en concreto: UV del build (3 m)
        if pmi is not None:
            f.material_index = pmi
        if uv_layer:
            n = f.normal.copy(); n.z = 0
            if n.length < 1e-4:
                n = Vector((1, 0, 0))
            t = Vector((0, 0, 1)).cross(n.normalized())
            for l in f.loops:
                q = l.vert.co
                l[uv_layer].uv = (q.dot(t) / tile, q.z / tile)
        clad += 1
        area += f.calc_area()
    log(f"revestimiento de paneles ({'activo' if pmi is not None else 'desactivado: concreto visto'}): {clad} caras · {area:.0f} m² en {len(wall_planes)} planos de muro")
    bm.transform(mw.inverted())
    bm.normal_update()
    bm.to_mesh(wall.data)
    bm.free()
    wall.data.update()
    log(f"vanos abiertos: {len(cuts)} ventanas · vidrios pasados a ventana: {recolored} · franjas opacas oscuras: {spandrels}")

# --------------------------------------------------------------------------------------
# 1d. Caras invertidas: el .skp trae caras con la normal hacia DENTRO del sólido (p. ej. la cara
#     inferior del gran alero: normal hacia arriba, dentro de la losa). Cycles hornea la oclusión
#     en la dirección de la normal, ve concreto pegado y la deja NEGRA. Regla: si el rayo que sale
#     por la normal choca enseguida (< 0,8 m) con la cara trasera de otra cara del mismo objeto,
#     estamos dentro del sólido y la cara se voltea.
# --------------------------------------------------------------------------------------
def fix_inverted_faces():
    dg = bpy.context.evaluated_depsgraph_get()
    fixed, objs = 0, 0
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith(PLANT_PREFIX)]:
        mats = [s.material.name if s.material else "" for s in o.material_slots]
        if not mats or all("Vidrio" in m or "Piscina_Agua" in m for m in mats):
            continue
        mw = o.matrix_world
        n3 = mw.to_3x3()
        flip = []
        for f in o.data.polygons:
            if "Vidrio" in mats[f.material_index] or f.area < 0.05:
                continue
            n = (n3 @ f.normal).normalized()
            c = mw @ f.center
            ok, loc, nor, idx, ob, _ = bpy.context.scene.ray_cast(dg, c + n * 0.003, n, distance=0.8)
            if ok and ob == o and nor.dot(n) > 0.9 and idx != f.index:
                flip.append(f.index)
                continue
            # Ranura fina invertida (alero del PH Sur): la cara exterior mira hacia otra cara a < 25 cm
            # que la mira de vuelta, y por detrás está el aire libre. Mira hacia la ranura en vez de
            # hacia fuera: se hornea oscura. Se voltea para que mire al exterior.
            if ok and ob == o and nor.dot(n) < -0.9 and (loc - c).length < 0.25:
                # aire libre detrás en al menos 2 de 5 puntos de la cara (bajo el centro puede haber
                # otra pieza, p. ej. el remate de un muro)
                pts = [c] + [(mw @ o.data.vertices[vi].co) * 0.7 + c * 0.3 for vi in list(f.vertices)[:4]]
                open_back = sum(1 for p in pts if not bpy.context.scene.ray_cast(dg, p - n * 0.003, -n, distance=0.5)[0])
                if open_back >= 2:
                    flip.append(f.index)
        if flip:
            bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
            bmesh.ops.reverse_faces(bm, faces=[bm.faces[i] for i in flip])
            bm.to_mesh(o.data); bm.free(); o.data.update()
            # Las normales de sombreado personalizadas del .skp NO se voltean con la cara: Cycles
            # seguiría horneando hacia dentro de la losa. Se eliminan (sombreado plano por cara).
            if o.data.has_custom_normals:
                with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
                    bpy.ops.mesh.customdata_custom_splitnormals_clear()
            me = o.data
            cn = me.corner_normals
            bad = sum(1 for i in flip if any(cn[li].vector.dot(me.polygons[i].normal) < 0.5 for li in me.polygons[i].loop_indices))
            if bad:
                log(f"  aviso: {o.name}: {bad} caras volteadas con normal de esquina opuesta")
            fixed += len(flip); objs += 1
    log(f"caras invertidas corregidas: {fixed} en {objs} mallas")


fix_inverted_faces()


# Caras degeneradas (área ~0) del .skp: no aportan nada visible y ensucian el atlas AO.
# Se eliminan antes del despliegue.
def remove_degenerate_faces():
    removed = 0
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith(PLANT_PREFIX)]:
        bm = bmesh.new(); bm.from_mesh(o.data)
        before = len(bm.faces)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges[:])
        tiny = [f for f in bm.faces if f.calc_area() < 1e-6]
        if tiny:
            bmesh.ops.delete(bm, geom=tiny, context="FACES")
        if len(bm.faces) != before:
            removed += before - len(bm.faces)
            bm.to_mesh(o.data); o.data.update()
        bm.free()
    log(f"caras degeneradas eliminadas: {removed}")


remove_degenerate_faces()


# Paños de perfilería sueltos del .skp: triángulos verticales de "Carbon" de ~1 m² que cruzan una
# ventana en diagonal (PH Norte, fachada Ávila) y la dejan tapada a la mitad. Un perfil real nunca
# mide más de unos centímetros de ancho, así que se eliminan las caras verticales de perfilería
# entre 0,8 y 5 m² (las mayores son tapas ocultas dentro del núcleo y no se tocan).
def remove_stray_frame_panels():
    removed = 0
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith(PLANT_PREFIX)]:
        mats = [s_.material for s_ in o.material_slots]
        if not any(m and "Carbon" in m.name for m in mats):
            continue
        rot = o.matrix_world.to_3x3()
        sc_ = o.matrix_world.to_scale(); k_area = abs(sc_.x * sc_.y * sc_.z) ** (2 / 3)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bad = [f for f in bm.faces
               if mats[f.material_index] and "Carbon" in mats[f.material_index].name
               and abs((rot @ f.normal).normalized().z) < 0.1 and 0.8 < f.calc_area() * k_area < 5.0]
        if bad:
            removed += len(bad)
            bmesh.ops.delete(bm, geom=bad, context="FACES")
            bm.to_mesh(o.data); o.data.update()
        bm.free()
    log(f"paños sueltos de perfilería eliminados: {removed}")


remove_stray_frame_panels()


# Caras coincidentes del .skp: dos caras en el mismo plano y en el mismo sitio (con la misma
# orientación, o la misma tras corregir las invertidas). Cada una recibe su propia sombra horneada
# y la GPU alterna entre ambas (mancha ondulada en las franjas de la fachada del Ávila). Se conserva
# la mayor y se eliminan las menores que quedan encima.
NOAO_COPIES = {}  # material -> copia "_SinAO" para las caras hundidas por solape parcial


def remove_coincident_faces():
    from mathutils.bvhtree import BVHTree
    removed = 0
    sunk_total = [0]
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith(PLANT_PREFIX)]:
        bm = bmesh.new(); bm.from_mesh(o.data)
        # se compara triángulo a triángulo: los polígonos del .skp solo se solapan en parte
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
        bm.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm)
        doomed = set()
        sunk = {}  # índice de la cara parcialmente tapada -> índice de la cara que la tapa
        for f in bm.faces:
            if f.index in doomed:
                continue
            af = f.calc_area()
            if af < 1e-4:
                continue
            cf = f.calc_center_median()
            probes = [cf] + [v.co * 0.75 + cf * 0.25 for v in f.verts]  # el centro puede caer fuera del solape
            near = {i2 for p_ in probes for (_l, _n, i2, _d) in tree.find_nearest_range(p_, 0.002)}
            for idx in sorted(near):
                if idx == f.index or idx in doomed:
                    continue
                g = bm.faces[idx]
                if g.normal.dot(f.normal) < 0.99:
                    continue
                if abs((g.calc_center_median() - f.calc_center_median()).dot(f.normal)) > 0.002:
                    continue
                ag = g.calc_area()
                # Se elimina solo si queda ENTERA sobre UNA sola cara mayor (todos sus vértices sobre g).
                # Si la cubren varias caras o el solape es parcial, se hunde 3 mm (1 cm dejaba un escalón visible como línea negra): nunca abre huecos.
                covered = all(any(i2 == idx for (_l, _n, i2, _d) in tree.find_nearest_range(v.co, 0.002)) for v in f.verts)
                if af < ag or (af == ag and f.index > idx):
                    if covered:
                        doomed.add(f.index)
                    else:
                        sunk[f.index] = idx  # solape parcial: se hunde tras el AO (abajo)
                    break
        # Solape parcial: la menor se hunde 3 mm detrás de la mayor (sin z-fighting y sin abrir huecos).
        # Su parte tapada queda negra en el horneado AO y el filtrado de textura sangraba ese negro como
        # líneas en el borde del solape (franja B, fachada del Ávila). Por eso la cara hundida pasa a una
        # copia de su material marcada "_SinAO": el visor no le aplica el atlas AO (es pared plana).
        sunk_refs = [bm.faces[i] for i in sunk if i not in doomed]
        moved = {}
        for fc in sunk_refs:
            for v in fc.verts:
                moved.setdefault(v.index, (v, fc.normal.copy()))
            mat_ = o.material_slots[fc.material_index].material if o.material_slots else None
            if mat_ and not mat_.name.endswith("_SinAO"):
                cp = NOAO_COPIES.get(mat_.name)
                if cp is None:
                    cp = mat_.copy(); cp.name = mat_.name + "_SinAO"; NOAO_COPIES[mat_.name] = cp
                slot = next((j for j, s_ in enumerate(o.material_slots) if s_.material == cp), None)
                if slot is None:
                    o.data.materials.append(cp); slot = len(o.data.materials) - 1
                fc.material_index = slot
        for v, n in moved.values():
            v.co -= n * 0.003
        sunk_total[0] += len(sunk_refs)
        if doomed or sunk_refs:
            bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
            bm.to_mesh(o.data); o.data.update()
            removed += len(doomed)
        bm.free()
    log(f"triángulos coincidentes eliminados: {removed} · hundidos 3 mm (sin AO) por solape parcial: {sunk_total[0]}")


remove_coincident_faces()

meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.visible_get()]
log("mallas visibles:", len(meshes), "· triángulos:", sum(len(o.data.polygons) for o in meshes))


def ao_targets():
    res = []
    for o in meshes:
        if o.name.startswith(PLANT_PREFIX):
            continue  # las plantas comparten malla (instancias): ocluyen pero no se hornean
        if "_Caroni_Piscina_" in o.name:
            continue  # piscinas trasplantadas: conservan su acabado de producción, sin atlas AO
        mats = [s.material.name for s in o.material_slots if s.material]
        if mats and all(m in NO_AO_MATERIALS for m in mats):
            continue
        res.append(o)
    return res


# --------------------------------------------------------------------------------------
# 2. Atlas UV de oclusión (un solo mapa compartido, densidad uniforme por área)
# --------------------------------------------------------------------------------------
targets = ao_targets()
if not a.skip_bake:
    for o in targets:
        me = o.data
        if me.users > 1:
            o.data = me.copy()
            me = o.data
        if AO_UV not in me.uv_layers:
            me.uv_layers.new(name=AO_UV)
        me.uv_layers.active = me.uv_layers[AO_UV]
    bpy.ops.object.select_all(action="DESELECT")
    for o in targets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Costuras en todas las aristas vivas (> 30°) y desdoble conforme de cada pieza plana, con escala
    # real y empaquetado sin solapes. smart_project agrupaba caras de igual orientación con un
    # límite de 66° y las proyectaba sobre un plano: caras apiladas (el alero a 29,97 m y una cavidad
    # cerrada de la losa a 30,4 m) quedaban superpuestas en el atlas y la cavidad, horneada negra,
    # pisaba al alero (techo negro por debajo).
    bpy.ops.mesh.select_mode(type="EDGE")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.mesh.edges_select_sharp(sharpness=0.5236)
    bpy.ops.mesh.mark_seam(clear=False)
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="CONFORMAL", margin=0.0015)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.0015, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    log("atlas AO desplegado en", len(targets), "mallas")

    if a.reuse_ao:
        log("AO reutilizado: misma geometría y atlas UV determinista (sin hornear)")
    else:
        # ----------------------------------------------------------------------------------
        # 3. Horneado AO con Cycles
        # ----------------------------------------------------------------------------------
        ao_img = bpy.data.images.new(AO_IMAGE_NAME, a.ao_size, a.ao_size, alpha=False, float_buffer=False)
        ao_img.colorspace_settings.name = "Non-Color"
        ao_img.generated_color = (1, 1, 1, 1)

        sc = bpy.context.scene
        sc.render.engine = "CYCLES"
        sc.cycles.device = "CPU"
        sc.cycles.samples = a.ao_samples
        sc.world = sc.world or bpy.data.worlds.new("World")
        sc.world.light_settings.distance = a.ao_distance
        sc.render.bake.margin = 6
        sc.render.bake.use_clear = True

        bake_nodes = []
        for o in targets:
            for s in o.material_slots:
                if not s.material or s.material.name in NO_AO_MATERIALS:
                    continue
                nt = s.material.node_tree
                n = nt.nodes.get("CaroniAOBake")
                if not n:
                    n = nt.nodes.new("ShaderNodeTexImage"); n.name = "CaroniAOBake"; n.location = (-400, -650)
                    uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = AO_UV; uvn.location = (-700, -650)
                    uvn.name = "CaroniAOUV"
                    nt.links.new(uvn.outputs["UV"], n.inputs["Vector"])
                    bake_nodes.append((nt, n))
                n.image = ao_img
                nt.nodes.active = n
        bpy.ops.object.select_all(action="DESELECT")
        for o in targets:
            o.select_set(True)
        bpy.context.view_layer.objects.active = targets[0]
        log(f"horneando AO {a.ao_size}px · {a.ao_samples} muestras · distancia {a.ao_distance} m …")
        bpy.ops.object.bake(type="AO", margin=6, use_clear=True)
        log("AO horneado")

        # El atlas se guarda como UNA imagen aparte (…_ao.webp) y el estudio la aplica como aoMap
        # sobre TEXCOORD_1. Declararlo como occlusionTexture haría que el exportador lo fusione con la
        # rugosidad de cada material (canal R del ORM): 7 copias del atlas y rugosidad reescalada.
        ao_file = os.path.splitext(a.out)[0] + "_ao.webp"
        ao_img.filepath_raw = ao_file
        ao_img.file_format = "WEBP"
        sc.render.image_settings.quality = 88
        ao_img.save()
        log("atlas AO:", ao_file, f"{os.path.getsize(ao_file) / 1e3:.0f} KB")
        for nt, n in bake_nodes:
            nt.nodes.remove(nt.nodes["CaroniAOUV"])
            nt.nodes.remove(n)

    # El UV de las texturas sigue siendo el activo de render: AO queda como TEXCOORD_1
    for o in targets:
        uvl = o.data.uv_layers
        uvl.active = uvl["UVMap"] if "UVMap" in uvl else uvl[0]
        for i, l in enumerate(uvl):
            l.active_render = (l.name == uvl.active.name)

# --------------------------------------------------------------------------------------
# 4. Exportación
# --------------------------------------------------------------------------------------
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(
    filepath=a.out,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_tangents=True,
    export_materials="EXPORT",
    export_image_format="WEBP",
    export_image_quality=82,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_position_quantization=16,
    export_draco_normal_quantization=12,
    export_draco_texcoord_quantization=14,
    export_gpu_instances=True,
    export_cameras=False,
    export_lights=False,
    use_visible=True,
)
log("GLB del estudio:", a.out, f"{os.path.getsize(a.out) / 1e6:.2f} MB")
