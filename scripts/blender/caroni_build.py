"""
Residencias Caroní: pipeline reproducible del modelo arquitectónico (Fase 1: geometría).

El .blend maestro (importación del .skp del arquitecto) NO se modifica: este script lo lee,
reconstruye la organización por unidades, añade las jardineras de las terrazas, limpia
normales y consolida por grupo y material, igual que espera ArchitecturalModelLoader.ts.

Uso (desde la raíz del repo):
  blender -b assets-source/models/residencias_caroni_master.blend \
          --python scripts/blender/caroni_build.py -- --out assets-source/build

Salidas en --out:
  caroni_build.blend    escena resultante (para inspección y fases siguientes)
  caroni_build.glb      glTF 2.0 básico, sin extensiones (válido para Maps Model3D)
  caroni_build.json     reporte de validación (rangos por unidad, conteos, avisos)
"""
import bpy, bmesh, sys, os, json, math, argparse, random
from collections import defaultdict
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

# --------------------------------------------------------------------------------------
# Configuración canónica (medida sobre el modelo, ver caroni_build.json)
# --------------------------------------------------------------------------------------
# Losas de piso terminado (m). Programa: sótano | PB dúplex | Nivel 2 | Nivel 3 | PH dúplex.
FLOOR_LEVELS = [
    ("core", -99.0),     # podio y sótano: estructura común
    ("PB", 4.4),         # Dúplex Jardín (4.4 y 8.4)
    ("Nivel1", 12.4),    # Residencias Nivel 2
    ("Nivel2", 16.4),    # Residencias Nivel 3
    ("PH", 20.4),        # Penthouse Mirador dúplex (20.4 y 24.4) + cubierta
]
UNIT_GROUPS = [f"{lvl}_{side}" for lvl, _ in FLOOR_LEVELS[1:] for side in ("Norte", "Sur")]
CORE_GROUP = "Estructura_Core"
CORE_NAME_PREFIXES = ("COLUMNA", "MURO")       # estructura común aunque quepa en una banda
REMOVE_MATERIALS = ("Caroni_Vegetacion_Jardineras",)  # esferas provisionales: se reemplazan en Fase 2
REMOVE_NAMES = ("Grupo#1.002",)                # trazado CAD suelto a 80 m del edificio (el loader ya lo ocultaba)
SPLIT_REFERENCE_FLOOR = 12.4                   # planta tipo usada para el eje y la línea N/S
SPLIT_MIN_EXTENT = 4.0                         # piezas más largas que esto se cortan en la línea N/S

TERRACE_PREFIX = "Grupo#92"                    # losas curvas de terraza (3 instancias)
PLANTER = dict(width=0.80, rim=0.14, height=0.45, soil_drop=0.06, inner_clearance=0.45)
PLANTER_SKIP_PREFIXES = ("COLUMNA",)           # no interrumpen la jardinera
PLANTER_SKIP_MATERIALS = ("Caroni_Vidrio_Barandas", "Caroni_Carbon_Perfiles", "Caroni_Vegetacion_Jardineras")
MAT_PLANTER = "Caroni_Concreto_Visto"
MAT_SOIL = "Caroni_Vegetacion_Jardineras"     # mantiene la palabra clave del loader
SMOOTH_ANGLE_DEG = 35.0
# Vegetación de jardineras (Fase 2): volúmenes blandos tipo maqueta + cascadas por el canto, semilla fija
VEGETATION = dict(seed="caroni-2026", spacing=1.12, patch=4, jitter=0.12, shrub_radius=(0.48, 0.85),
                  hang_threshold=0.45, hang_length=(1.1, 2.2))
# Semántica de las losas de terraza (renders oficiales): canto de concreto visto, plafón de madera
TERRACE_EDGE_MATERIAL = "Caroni_Concreto_Visto"
TERRACE_SOFFIT_MATERIAL = "Caroni_Madera_Teca"
# Piscinas: el edificio tiene dos y ambas se conservan en su sitio (jardín sur, +4.30, y Grupo#53,
# +0.30). Sólo se corrigen sus UV y los bordes pintados de agua (fix_pool_water).
POOL_WATER_MATERIAL = "Caroni_Piscina_Agua"
POOL_RIM_MATERIAL = "Caroni_Granito_Pisos"
POOL_UV_TILE_M = 2.5
# Tamaño real (m) de una tesela de textura por material: [ancho, alto]. Debe coincidir con el
# diseño de cada textura procedural de scripts/bake-caroni-pbr-glb.mjs (p. ej. 8 lamas de corten
# en 1.6 m = lamas de 20 cm; 4 x 2 paneles de concreto en 3.2 x 2.4 m = formaleta de 1.6 x 0.6 m).
UV_TILE_METERS = {
    "Caroni_Concreto_Visto": (3.2, 2.4),
    "Caroni_Madera_Teca": (2.0, 2.0),
    "Caroni_Terracota_Corten": (1.6, 2.4),
    "Caroni_Piedra_Laja_Negra": (1.8, 1.2),
    "Caroni_Granito_Pisos": (2.4, 2.4),
    "Caroni_Vegetacion_Jardineras": (1.6, 1.6),
    "Caroni_Piedra_Fluted_Blanca": (2.4, 2.0),
    "Caroni_Cesped_Jardin": (3.0, 3.0),
    "Caroni_Piscina_Agua": (POOL_UV_TILE_M, POOL_UV_TILE_M),
    "Caroni_Carbon_Perfiles": (1.2, 1.2),
    "Caroni_Vidrio_Arquitectonico": (2.4, 2.4),
    "Caroni_Vidrio_Barandas": (2.4, 2.4),
}
UV_TILE_DEFAULT = (2.4, 2.4)

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="assets-source/build")
args = ap.parse_args(argv)
OUT = os.path.abspath(args.out)
os.makedirs(OUT, exist_ok=True)
report = {"warnings": []}


def log(*a):
    print("[caroni]", *a, flush=True)


def world_bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector(map(min, *ws)), Vector(map(max, *ws))


def level_of(z):
    name = FLOOR_LEVELS[0][0]
    for lvl, fz in FLOOR_LEVELS:
        if z >= fz - 1e-3:
            name = lvl
    return name


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def ensure_material(name):
    m = bpy.data.materials.get(name)
    if m is None:
        report["warnings"].append(f"material {name} no existía; creado neutro")
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    return m


# --------------------------------------------------------------------------------------
# 0. Partir de la escena maestra sin jerarquía previa
# --------------------------------------------------------------------------------------
scene = bpy.context.scene
for o in list(scene.objects):
    if o.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(o, do_unlink=True)
for o in mesh_objects():
    if o.parent:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
for o in list(scene.objects):
    if o.type == "EMPTY":
        bpy.data.objects.remove(o, do_unlink=True)

removed = 0
for o in mesh_objects():
    mats = {s.material.name for s in o.material_slots if s.material}
    if o.name in REMOVE_NAMES:
        report.setdefault("removed_objects", []).append(o.name)
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    if mats and mats <= set(REMOVE_MATERIALS):
        bpy.data.objects.remove(o, do_unlink=True)
        removed += 1
report["removed_placeholder_vegetation"] = removed
log("mallas de partida:", len(mesh_objects()), "| vegetación provisional retirada:", removed)


# --------------------------------------------------------------------------------------
# 1. Eje del edificio y línea Norte/Sur (derivados de la geometría, no supuestos)
# --------------------------------------------------------------------------------------
def up_faces_at(z, objs, tol=0.03):
    """(centro, área, aristas de contorno) de caras horizontales hacia arriba a la cota z."""
    out = []
    for o in objs:
        mw = o.matrix_world
        n3 = mw.to_3x3().inverted().transposed()
        for p in o.data.polygons:
            n = (n3 @ p.normal).normalized()
            c = mw @ p.center
            if n.z > 0.98 and abs(c.z - z) < tol:
                s = mw.to_scale()
                out.append((o, p, c, p.area * abs(s.x * s.y)))
    return out


plate = up_faces_at(SPLIT_REFERENCE_FLOOR, mesh_objects())
# ángulo dominante de las aristas de la planta tipo (mod 90°), ponderado por longitud
hist = defaultdict(float)
for o, p, c, a in plate:
    mw = o.matrix_world
    vs = [mw @ o.data.vertices[i].co for i in p.vertices]
    for i in range(len(vs)):
        d = vs[(i + 1) % len(vs)] - vs[i]
        L = d.xy.length
        if L > 0.5:
            ang = math.degrees(math.atan2(d.y, d.x)) % 90.0
            if ang > 45:
                ang -= 90
            hist[round(ang * 2) / 2] += L
axis_deg = max(hist.items(), key=lambda kv: kv[1])[0]
ax = math.radians(axis_deg)
u_axis = Vector((math.cos(ax), math.sin(ax), 0))      # a lo largo de la fachada
n_axis = Vector((-math.sin(ax), math.cos(ax), 0))     # hacia el Norte (+Y = Norte en el maestro)

# offset que reparte el área de la planta tipo 50/50 (unidades de 415 m² cada una)
samples = sorted(((c.to_2d().to_3d().dot(n_axis), a) for _, _, c, a in plate))
total = sum(a for _, a in samples)
acc = 0.0
split_d = samples[0][0]
for d, a in samples:
    acc += a
    if acc >= total / 2:
        split_d = d
        break
report["axis_deg"] = axis_deg
report["split_offset_m"] = round(split_d, 3)
report["reference_plate_area_m2"] = round(total, 1)
log(f"eje del edificio {axis_deg}° | línea N/S a {split_d:.2f} m | planta tipo {total:.0f} m²")


def signed(p):
    return Vector((p.x, p.y, 0)).dot(n_axis) - split_d


# --------------------------------------------------------------------------------------
# 2. Jardineras sobre el borde libre de las terrazas
# --------------------------------------------------------------------------------------
def make_single(o):
    if o.data.users > 1:
        o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)


def resample(pts, closed, step):
    """Puntos equiespaciados a lo largo de la polilínea: (posición, tangente, índice de tramo, t)."""
    seq = pts + [pts[0]] if closed else pts
    out, carry = [], 0.0
    for i in range(len(seq) - 1):
        a, b = seq[i], seq[i + 1]
        L = (b - a).length
        if L < 1e-6:
            continue
        s = carry
        while s < L:
            t = s / L
            out.append((a.lerp(b, t), (b - a) / L, i % len(pts), t))
            s += step
        carry = s - L
    return out


def smooth_noise(rng, n, scale):
    """Ruido 1D suave (interpolación de valores aleatorios cada `scale` muestras)."""
    knots = [rng.random() for _ in range(n // max(1, scale) + 2)]
    vals = []
    for i in range(n):
        k, f = divmod(i / max(1, scale), 1)
        k = int(k)
        f = f * f * (3 - 2 * f)
        vals.append(knots[k] * (1 - f) + knots[k + 1] * f)
    return vals


def add_vegetation(bm, chain_data, z_soil, seed_name):
    """Arbustos facetados sobre la tierra y vegetación colgante por el canto (estilo maqueta).
    Determinístico: misma semilla -> misma vegetación en cada build."""
    rng = random.Random(f"{VEGETATION['seed']}:{seed_name}")
    V = VEGETATION
    new_faces = []

    def clump(center, r, squash, subdiv):
        mat = Matrix.Translation(center) @ Matrix.Diagonal((1, 1, squash, 1))
        res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r, matrix=mat)
        for v in res["verts"]:
            d = v.co - center
            v.co = center + d * (1 + rng.uniform(-V["jitter"], V["jitter"]))
        faces = {f for v in res["verts"] for f in v.link_faces}
        new_faces.extend(faces)

    for pts, offs, closed in chain_data:
        n = len(pts)
        samples = resample(pts, closed, V["spacing"])
        density = smooth_noise(rng, len(samples), V["patch"])
        for k, (p, tan, i, t) in enumerate(samples):
            off = offs[i].lerp(offs[(i + 1) % n], t)
            inward = off.normalized()
            p = p + tan * rng.uniform(-0.3, 0.3) * V["spacing"]   # rompe el ritmo regular
            # arbustos: volúmenes blandos de tamaño variable que se solapan en una banda continua
            across = PLANTER["rim"] + rng.uniform(0.3, 0.7) * (PLANTER["width"] - 2 * PLANTER["rim"])
            r = rng.uniform(*V["shrub_radius"]) * (0.7 + 0.6 * density[k])
            c = Vector((p.x + inward.x * across, p.y + inward.y * across, z_soil + r * 0.15))
            clump(c, r, rng.uniform(0.65, 0.95), 2)
            if rng.random() < 0.15:   # brote menor que rompe la silueta
                rs = r * rng.uniform(0.45, 0.65)
                clump(c + tan * r * rng.choice((-0.8, 0.8)) + Vector((0, 0, r * 0.35)), rs, 1.0, 2)
            # cascada: donde el ruido supera el umbral cuelga por fuera del canto y lo rebasa
            if density[k] > V["hang_threshold"]:
                f = (density[k] - V["hang_threshold"]) / (1 - V["hang_threshold"])
                L = V["hang_length"][0] + (V["hang_length"][1] - V["hang_length"][0]) * f * rng.uniform(0.75, 1.0)
                rr = rng.uniform(0.32, 0.48)
                top_z = z_soil + PLANTER["soil_drop"]
                c = Vector((p.x - inward.x * rr * 0.55, p.y - inward.y * rr * 0.55, top_z - L / 2))
                clump(c, rr, (L / 2) / rr, 2)
                if L > 1.5:   # punta irregular: un segundo volumen más corto al lado
                    L2 = L * rng.uniform(0.5, 0.75)
                    c2 = Vector((c.x, c.y, top_z - L2 / 2)) + tan * rr * rng.choice((-1.1, 1.1))
                    clump(c2, rr * 0.8, (L2 / 2) / (rr * 0.8), 2)
    for f in new_faces:
        f.material_index = 1
        f.smooth = True
    return sum(len(f.verts) - 2 for f in new_faces)


def build_planter(slab, others_bvh):
    make_single(slab)
    me = slab.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    ztop = max(v.co.z for v in bm.verts)
    top = [f for f in bm.faces if f.normal.z > 0.98 and abs(f.calc_center_median().z - ztop) < 0.02]
    topset = set(top)
    slab_bvh = BVHTree.FromBMesh(bm)
    def inward(p, d):
        """normal 2D de la arista que apunta hacia la losa."""
        nrm = Vector((-d.y, d.x, 0)).normalized()
        probe = Vector((p.x + nrm.x * 0.1, p.y + nrm.y * 0.1, ztop + 0.5))
        hit = slab_bvh.ray_cast(probe, Vector((0, 0, -1)), 1.0)
        return nrm if hit[0] is not None else -nrm

    # aristas de contorno de la cara superior; es "libre" si hacia afuera no sigue un piso
    # a la misma cota ni hay fachada (muro o vidrio) pegada al borde
    bedges = [e for e in bm.edges if sum(1 for f in e.link_faces if f in topset) == 1]
    ext = []
    diag = defaultdict(int)
    for e in bedges:
        a, b = e.verts[0].co, e.verts[1].co
        if (b - a).xy.length < 1e-4:
            continue
        mid = (a + b) / 2
        out_dir = -inward(mid, (b - a).normalized())
        probe = mid + out_dir * 0.30
        floor_hit = others_bvh.ray_cast(Vector((probe.x, probe.y, ztop + 0.5)), Vector((0, 0, -1)), 0.7)
        wall_hit = others_bvh.find_nearest(Vector((probe.x, probe.y, ztop + 1.2)), PLANTER["inner_clearance"])
        diag["floor"] += floor_hit[0] is not None
        diag["wall"] += wall_hit[0] is not None
        if floor_hit[0] is None and wall_hit[0] is None:
            ext.append(e)
    diag.update(top=len(top), boundary=len(bedges), free=len(ext), ztop=round(ztop, 2))
    log("diagnóstico jardinera", slab.name, dict(diag))
    # encadenar aristas exteriores en polilíneas (abiertas o cerradas)
    adj = defaultdict(list)
    for e in ext:
        adj[e.verts[0]].append(e)
        adj[e.verts[1]].append(e)
    used, chains = set(), []

    def walk(v, e):
        pts = [v.co.copy()]
        while e is not None and e not in used:
            used.add(e)
            v = e.other_vert(v)
            pts.append(v.co.copy())
            nxt = [x for x in adj[v] if x not in used]
            e = nxt[0] if len(adj[v]) == 2 and nxt else None
        return pts

    starts = [v for v, es in adj.items() if len(es) != 2]
    for v in starts:
        for e in adj[v]:
            if e not in used:
                chains.append(walk(v, e))
    for e in ext:
        if e not in used:
            chains.append(walk(e.verts[0], e))
    chains = [c for c in chains if sum((c[i + 1] - c[i]).length for i in range(len(c) - 1)) > 1.5]
    bm.free()

    out = bmesh.new()
    h, w, rim, drop = PLANTER["height"], PLANTER["width"], PLANTER["rim"], PLANTER["soil_drop"]
    soil_faces = []
    chain_data = []
    for pts in chains:
        closed = (pts[0] - pts[-1]).length < 1e-4
        if closed:
            pts = pts[:-1]
        n = len(pts)
        offs = []
        for i in range(n):
            prev_d = (pts[i] - pts[i - 1]) if (i > 0 or closed) else (pts[1] - pts[0])
            next_d = (pts[(i + 1) % n] - pts[i]) if (i < n - 1 or closed) else (pts[-1] - pts[-2])
            n1 = inward(pts[i], prev_d.normalized() if prev_d.length else next_d.normalized())
            n2 = inward(pts[i], next_d.normalized() if next_d.length else prev_d.normalized())
            m = (n1 + n2)
            m = m.normalized() if m.length > 1e-6 else n1
            cos_half = max(0.5, m.dot(n1))   # inglete limitado a 2x
            offs.append(m / cos_half)
        chain_data.append((pts, offs, closed))
        rings = {}
        for key, off, z in (("o0", 0.0, ztop), ("o1", 0.0, ztop + h), ("r1", rim, ztop + h),
                            ("r2", rim, ztop + h - drop), ("i2", w - rim, ztop + h - drop),
                            ("i1", w - rim, ztop + h), ("w1", w, ztop + h), ("w0", w, ztop)):
            rings[key] = [out.verts.new((pts[i].x + offs[i].x * off, pts[i].y + offs[i].y * off, z)) for i in range(n)]
        order = ["o0", "o1", "r1", "r2", "i2", "i1", "w1", "w0"]
        segs = range(n) if closed else range(n - 1)
        for i in segs:
            j = (i + 1) % n
            for k in range(len(order) - 1):
                A, B = rings[order[k]], rings[order[k + 1]]
                f = out.faces.new((A[i], A[j], B[j], B[i]))
                if order[k] == "r2" and order[k + 1] == "i2":
                    soil_faces.append(f)
        if not closed:
            for idx in (0, n - 1):
                cap = [rings[k][idx] for k in order]
                out.faces.new(cap if idx == 0 else list(reversed(cap)))
    soil_set = set(soil_faces)
    for f in out.faces:
        f.material_index = 1 if f in soil_set else 0
    bmesh.ops.recalc_face_normals(out, faces=out.faces[:])
    veg_tris = add_vegetation(out, chain_data, ztop + h - drop, slab.name)
    pm = bpy.data.meshes.new(f"Jardinera_{slab.name}")
    out.to_mesh(pm)
    out.free()
    pm.materials.append(ensure_material(MAT_PLANTER))
    pm.materials.append(ensure_material(MAT_SOIL))
    po = bpy.data.objects.new(pm.name, pm)
    # La jardinera pertenece al nivel de su losa aunque las cascadas cuelguen hasta el piso de abajo
    po["caroni_floor_z"] = ztop
    scene.collection.objects.link(po)
    length = sum((c[i + 1] - c[i]).length for c in chains for i in range(len(c) - 1))
    return po, round(length, 1), len(chains), veg_tris


terraces = [o for o in mesh_objects() if o.name.startswith(TERRACE_PREFIX)]
report["planters"] = []
for slab in terraces:
    lo, hi = world_bbox(slab)
    others = []
    for o in mesh_objects():
        if o is slab or o.name.startswith(PLANTER_SKIP_PREFIXES):
            continue
        mats = {s.material.name for s in o.material_slots if s.material}
        if mats and mats <= set(PLANTER_SKIP_MATERIALS):
            continue
        olo, ohi = world_bbox(o)
        if ohi.z - olo.z < 1.6:   # barandas y antepechos no son fachada
            continue
        if olo.z <= hi.z + 0.3 <= ohi.z and olo.x < hi.x + 1 and ohi.x > lo.x - 1 and olo.y < hi.y + 1 and ohi.y > lo.y - 1:
            others.append(o)
    bm = bmesh.new()
    for o in others:
        tmp = bmesh.new()
        tmp.from_mesh(o.data)
        tmp.transform(o.matrix_world)
        tmp_me = bpy.data.meshes.new("_tmp")
        tmp.to_mesh(tmp_me)
        bm.from_mesh(tmp_me)
        bpy.data.meshes.remove(tmp_me)
        tmp.free()
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    po, length, nchains, veg_tris = build_planter(slab, bvh)
    report["planters"].append({"slab": slab.name, "planter": po.name, "length_m": length, "chains": nchains, "vegetation_tris": veg_tris})
    log(f"jardinera sobre {slab.name}: {length} m en {nchains} tramos")
if len(terraces) != 3:
    report["warnings"].append(f"se esperaban 3 losas de terraza {TERRACE_PREFIX}, hay {len(terraces)}")


# --------------------------------------------------------------------------------------
# 2b. Materiales aprobados: cada cara hereda el material de la cara equivalente del GLB
#     de referencia (allí se asignaron a mano el césped del jardín y la piedra acanalada,
#     que el .blend maestro no tiene). Las jardineras nuevas conservan los suyos.
# --------------------------------------------------------------------------------------
def transfer_reference_materials(path, skip):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    ref_objs = [o for o in bpy.data.objects if o not in before]
    verts, polys, pmat = [], [], []
    for o in ref_objs:
        if o.type != "MESH":
            continue
        mw = o.matrix_world
        base = len(verts)
        verts += [mw @ v.co for v in o.data.vertices]
        for p in o.data.polygons:
            polys.append([base + i for i in p.vertices])
            m = o.material_slots[p.material_index].material if o.material_slots else None
            pmat.append(m.name.split(".")[0] if m else None)
    ref_mats = {}
    for o in ref_objs:
        for s in getattr(o, "material_slots", []):
            if s.material:
                ref_mats.setdefault(s.material.name.split(".")[0], s.material)
    tree = BVHTree.FromPolygons(verts, polys)
    for o in ref_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    # materiales que sólo existen en la referencia pasan a llamarse limpio
    for name, m in ref_mats.items():
        if name not in bpy.data.materials or bpy.data.materials[name] is m:
            m.name = name
    changed = moved = 0
    for o in mesh_objects():
        if o in skip:
            continue
        if o.data.users > 1:
            o.data = o.data.copy()
        me, mw = o.data, o.matrix_world
        n3 = mw.to_3x3().inverted().transposed()
        slots = {s.material.name: i for i, s in enumerate(o.material_slots) if s.material}
        for p in me.polygons:
            c = mw @ p.center
            loc, nrm, idx, dist = tree.find_nearest(c, 0.05)
            if idx is None:
                continue
            target = pmat[idx]
            cur = o.material_slots[p.material_index].material if o.material_slots else None
            if not target or (cur and cur.name == target):
                continue
            if target not in slots:
                me.materials.append(bpy.data.materials[target])
                slots[target] = len(me.materials) - 1
            p.material_index = slots[target]
            changed += 1
    return changed


REFERENCE_GLB = os.path.abspath("assets-source/models/residencias_caroni_materials.reference.glb")  # asignación aprobada, congelada
planter_objs = {bpy.data.objects[p["planter"]] for p in report["planters"]}
if os.path.exists(REFERENCE_GLB):
    report["faces_material_from_reference"] = transfer_reference_materials(REFERENCE_GLB, planter_objs)
    log("caras que heredan material de la referencia:", report["faces_material_from_reference"])
else:
    report["warnings"].append("sin GLB de referencia: se conservan los materiales del maestro")


def apply_terrace_semantics(slabs):
    """Canto vertical -> concreto visto; plafón (cara inferior) -> madera. La pisada se conserva."""
    edge, soffit = bpy.data.materials[TERRACE_EDGE_MATERIAL], bpy.data.materials[TERRACE_SOFFIT_MATERIAL]
    count = 0
    for o in slabs:
        me = o.data
        slots = {s.material.name: i for i, s in enumerate(o.material_slots) if s.material}
        for m in (edge, soffit):
            if m.name not in slots:
                me.materials.append(m)
                slots[m.name] = len(me.materials) - 1
        for p in me.polygons:
            if abs(p.normal.z) < 0.5:
                p.material_index = slots[edge.name]
                count += 1
            elif p.normal.z < -0.98:
                p.material_index = slots[soffit.name]
                count += 1
    return count


report["terrace_faces_semantic"] = apply_terrace_semantics(terraces)


def fix_pool_water():
    """
    Las dos piscinas comparten material de agua, pero la de Grupo#53 llega del .skp con UV en
    pulgadas (-259..253): la textura se promedia a un color plano. Toda cara de agua recibe UV
    métricas planas (1 tesela = POOL_UV_TILE_M) y los bordes verticales pintados de agua pasan a
    piedra de borde (POOL_RIM_MATERIAL).
    """
    rim = ensure_material(POOL_RIM_MATERIAL)
    faces_uv = faces_rim = 0
    for o in list(mesh_objects()):
        idx = {i for i, s in enumerate(o.material_slots) if s.material and s.material.name == POOL_WATER_MATERIAL}
        if not idx:
            continue
        make_single(o)
        me = o.data
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        uv = me.uv_layers.active.data
        mw = o.matrix_world
        rim_slot = next((i for i, s in enumerate(o.material_slots) if s.material == rim), None)
        if rim_slot is None:
            me.materials.append(rim)
            rim_slot = len(me.materials) - 1
        for p in me.polygons:
            if p.material_index not in idx:
                continue
            n = (mw.to_3x3() @ p.normal).normalized()
            vertical = abs(n.z) < 0.5
            if vertical:
                p.material_index = rim_slot
                faces_rim += 1
            else:
                faces_uv += 1
            for li in p.loop_indices:
                w = mw @ me.vertices[me.loops[li].vertex_index].co
                # horizontal: planta XY; vertical: desarrollo a lo largo de la cara y altura
                uv[li].uv = ((w.x + w.y) / POOL_UV_TILE_M, w.z / POOL_UV_TILE_M) if vertical else (
                    w.x / POOL_UV_TILE_M, w.y / POOL_UV_TILE_M)
    report["pool_water"] = {"faces_uv_metric": faces_uv, "vertical_faces_to_rim": faces_rim}
    log("piscinas: UV métricas en", faces_uv, "caras de agua;", faces_rim, "bordes verticales a piedra")


fix_pool_water()


def apply_metric_uvs():
    """
    El .skp trae UV en pulgadas o arbitrarias en buena parte de las caras: las texturas se repiten
    cientos de veces y se ven como una trama de puntos. Se reproyecta TODO el modelo con UV
    métricas por caja (eje dominante de la normal en mundo), con el tamaño de tesela real de cada
    material: así concreto, corten, piedra o agua se ven a su escala en el Estudio y en Maps.
    """
    faces = 0
    for o in list(mesh_objects()):
        if not o.material_slots:
            continue
        make_single(o)
        me = o.data
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        uv = me.uv_layers.active.data
        mw = o.matrix_world
        rot = mw.to_3x3()
        tiles = [UV_TILE_METERS.get(s.material.name if s.material else "", UV_TILE_DEFAULT) for s in o.material_slots]
        for p in me.polygons:
            tu, tv = tiles[p.material_index] if p.material_index < len(tiles) else UV_TILE_DEFAULT
            n = (rot @ p.normal).normalized()
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for li in p.loop_indices:
                w = mw @ me.vertices[me.loops[li].vertex_index].co
                if az >= ax and az >= ay:          # suelos, losas, agua: planta
                    u, v = w.x / tu, w.y / tv
                elif ax >= ay:                     # fachadas este/oeste: desarrollo en Y, altura Z
                    u, v = w.y / tu, w.z / tv
                else:                              # fachadas norte/sur: desarrollo en X, altura Z
                    u, v = w.x / tu, w.z / tv
                uv[li].uv = (u, v)
            faces += 1
    report["metric_uv_faces"] = faces
    log("UV métricas por caja en", faces, "caras")


apply_metric_uvs()



# --------------------------------------------------------------------------------------
# 3. Clasificación por banda de nivel y lado; corte de piezas que cruzan la línea N/S
# --------------------------------------------------------------------------------------
def classify_level(o):
    lo, hi = world_bbox(o)
    if o.name.startswith(CORE_NAME_PREFIXES):
        return CORE_GROUP
    if "caroni_floor_z" in o:   # piezas generadas con nivel explícito (jardineras)
        lvl = level_of(float(o["caroni_floor_z"]) + 0.01)
        return CORE_GROUP if lvl == "core" else lvl
    a, b = level_of(lo.z + 0.3), level_of(hi.z - 0.3)
    if a == b:
        lvl = a
    else:
        # losa: su cara superior coincide con un piso terminado -> pertenece a la unidad de arriba
        tops = [fz for _, fz in FLOOR_LEVELS if abs(hi.z - fz) < 0.15]
        if tops and (hi.z - lo.z) <= 1.3:
            lvl = level_of(tops[0])
        else:
            return CORE_GROUP
    return CORE_GROUP if lvl == "core" else lvl


def bisect_copy(o, keep_positive):
    c = o.copy()
    c.data = o.data.copy()
    scene.collection.objects.link(c)
    make_single(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    co = n_axis * split_d
    res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5,
                                 plane_co=co, plane_no=n_axis,
                                 clear_outer=keep_positive is False, clear_inner=keep_positive is True)
    cut = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
    if cut:
        try:
            bmesh.ops.holes_fill(bm, edges=cut, sides=0)
        except Exception:
            pass
    bm.to_mesh(c.data)
    bm.free()
    return c if len(c.data.polygons) else (bpy.data.objects.remove(c, do_unlink=True) or None)


assign = {}
split_count = 0
for o in list(mesh_objects()):
    lvl = classify_level(o)
    if lvl == CORE_GROUP:
        assign[o] = CORE_GROUP
        continue
    lo, hi = world_bbox(o)
    corners = [Vector((x, y, 0)) for x in (lo.x, hi.x) for y in (lo.y, hi.y)]
    ds = [signed(p) for p in corners]
    extent = max((hi - lo).x, (hi - lo).y)
    if min(ds) < -0.25 and max(ds) > 0.25 and extent > SPLIT_MIN_EXTENT:
        north = bisect_copy(o, True)
        south = bisect_copy(o, False)
        bpy.data.objects.remove(o, do_unlink=True)
        if north:
            assign[north] = f"{lvl}_Norte"
        if south:
            assign[south] = f"{lvl}_Sur"
        split_count += 1
    else:
        c = (lo + hi) / 2
        assign[o] = f"{lvl}_Norte" if signed(c) >= 0 else f"{lvl}_Sur"
report["split_objects"] = split_count
log("piezas cortadas en la línea N/S:", split_count)


# --------------------------------------------------------------------------------------
# 4. Consolidación por grupo y material + normales limpias
# --------------------------------------------------------------------------------------
def run_on(objs, active, op, **kw):
    with bpy.context.temp_override(selected_objects=objs, selected_editable_objects=objs,
                                   active_object=active, object=active):
        op(**kw)


groups = defaultdict(list)
for o, g in assign.items():
    groups[g].append(o)

empties = {}
for g in [CORE_GROUP] + UNIT_GROUPS:
    e = bpy.data.objects.new(g, None)
    scene.collection.objects.link(e)
    empties[g] = e

def clean_normals(me):
    """Quita normales personalizadas heredadas de SketchUp y suaviza por ángulo."""
    for name in ("custom_normal",):
        if name in me.attributes:
            me.attributes.remove(me.attributes[name])
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(SMOOTH_ANGLE_DEG))


final_objects = []
for g, objs in groups.items():
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
    base = objs[0]
    if len(objs) > 1:
        run_on(objs, base, bpy.ops.object.join)
    base.data.transform(base.matrix_world)
    base.matrix_world = Matrix.Identity(4)
    # separar por material (bmesh, sin modo edición)
    by_mat = defaultdict(list)
    for i, m in enumerate(base.data.materials):
        if m is not None:
            by_mat[m.name].append(i)
    for mname, idxs in sorted(by_mat.items()):
        bm = bmesh.new()
        bm.from_mesh(base.data)
        keep = set(idxs)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in keep], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        if not bm.faces:
            bm.free()
            continue
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0005)
        for f in bm.faces:
            f.material_index = 0
        name = f"{g}_{mname}"
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(bpy.data.materials[mname])
        clean_normals(me)
        p = bpy.data.objects.new(name, me)
        scene.collection.objects.link(p)
        p.parent = empties[g]
        final_objects.append(p)
    bpy.data.objects.remove(base, do_unlink=True)

for e in empties.values():
    if not e.children:
        report["warnings"].append(f"grupo {e.name} vacío")


# --------------------------------------------------------------------------------------
# 5. Validación
# --------------------------------------------------------------------------------------
band = {lvl: (fz, FLOOR_LEVELS[i + 1][1] if i + 1 < len(FLOOR_LEVELS) else 40.0)
        for i, (lvl, fz) in enumerate(FLOOR_LEVELS)}
levels = {}
tris_total = 0
for g, e in empties.items():
    zs, tris, area = [], 0, 0.0
    for c in e.children:
        tris += sum(len(p.vertices) - 2 for p in c.data.polygons)
        if c.name.endswith(MAT_SOIL):
            continue   # la vegetación cuelga por debajo de su losa a propósito: no cuenta para la banda
        lo, hi = world_bbox(c)
        zs += [lo.z, hi.z]
    tris_total += tris
    info = {"meshes": len(e.children), "tris": tris}
    if zs:
        info["z"] = [round(min(zs), 2), round(max(zs), 2)]
        if g != CORE_GROUP:
            lvl = g.rsplit("_", 1)[0]
            fz, nz = band[lvl]
            ok = min(zs) >= fz - 1.05 and max(zs) <= nz + 0.4 if lvl != "PH" else min(zs) >= fz - 1.05
            info["dentro_de_banda"] = bool(ok)
            if not ok:
                report["warnings"].append(f"{g} fuera de su banda: z {info['z']} (banda {fz}–{nz})")
    levels[g] = info
report["groups"] = levels
report["tris_total"] = tris_total
lo_all = Vector((1e9,) * 3)
hi_all = Vector((-1e9,) * 3)
for o in final_objects:
    lo, hi = world_bbox(o)
    lo_all = Vector(map(min, lo_all, lo))
    hi_all = Vector(map(max, hi_all, hi))
report["bbox_m"] = [round(v, 2) for v in (hi_all - lo_all)]
report["height_above_podium_m"] = round(hi_all.z - 4.4, 2)

# --------------------------------------------------------------------------------------
# 6. Guardar y exportar
# --------------------------------------------------------------------------------------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "caroni_build.blend"), copy=True)
glb = os.path.join(OUT, "caroni_build.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=True,
                          export_draco_mesh_compression_enable=False, export_extras=False,
                          export_cameras=False, export_lights=False,
                          export_image_format="NONE")  # texturas: las genera bake-caroni-pbr-glb.mjs
report["glb_bytes"] = os.path.getsize(glb)
with open(os.path.join(OUT, "caroni_build.json"), "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=1)
log("REPORT", json.dumps(report, ensure_ascii=False))
