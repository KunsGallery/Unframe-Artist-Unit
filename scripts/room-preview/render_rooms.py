"""Renders the walls of the room preview, in metres, so a work can be hung at its true size.

/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/room-preview/render_rooms.py -- public/assets/rooms [room ...] [--draft]

The camera is square to the wall (y = 0), so one centimetre of wall is the same number of
pixels everywhere. Sizes here must match app/room-preview/rooms.ts.
"""
import bpy, math, random, sys
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
draft = "--draft" in args
args = [a for a in args if a != "--draft"]
out, only = args[0], args[1:]
# width and height of the wall seen, height of the picture's bottom edge (below the floor line), eye height
VIEWS = {
    "living": (4.5, 3.0, -0.42), "bedroom": (4.5, 3.0, -0.42), "study": (3.6, 2.4, -0.30),
    "office": (5.4, 3.6, -0.55), "gallery": (7.5, 5.0, -0.75), "concrete": (7.5, 5.0, -0.75),
}

def mat(name, color, rough=.6, noise=0, scale=60, metal=0, bump=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; b = n["Principled BSDF"]
    rgb = [((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294.6 for c in color] + [1]
    b.inputs["Base Color"].default_value = rgb; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if noise or bump:
        co = n.new("ShaderNodeTexCoord"); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 8
        l.new(co.outputs["Object"], t.inputs["Vector"])
        if noise:
            r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .7
            r.color_ramp.elements[0].color = [c * (1 - noise) for c in rgb[:3]] + [1]; r.color_ramp.elements[1].color = [min(1, c * (1 + noise)) for c in rgb[:3]] + [1]
            l.new(t.outputs["Fac"], r.inputs["Fac"]); l.new(r.outputs["Color"], b.inputs["Base Color"])
        if bump:
            p = n.new("ShaderNodeBump"); p.inputs["Strength"].default_value = bump; p.inputs["Distance"].default_value = .004
            l.new(t.outputs["Fac"], p.inputs["Height"]); l.new(p.outputs["Normal"], b.inputs["Normal"])
    return m

def glow(name, color, power):
    m = mat(name, color); b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = b.inputs["Base Color"].default_value; b.inputs["Emission Strength"].default_value = power
    return m

def finish(o, m, bevel=0, segments=4):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel:
        x = o.modifiers.new("b", "BEVEL"); x.width = bevel; x.segments = segments
        for p in o.data.polygons: p.use_smooth = True
    return o

def box(x, y, z, w, d, h, m, bevel=.004, rot=0):
    """x is the centre, y the distance of the back from the wall, z the underside."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -(y + d / 2), z + h / 2)); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler[2] = rot
    return finish(o, m, min(bevel, w / 2.1, d / 2.1, h / 2.1))

def cushion(x, y, z, w, d, h, m, tilt=0, turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -(y + d / 2), z + h / 2)); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = 4
    a = o.data.attributes.new("crease_edge", "FLOAT", "EDGE")
    for v in a.data: v.value = .62
    o.rotation_euler = (tilt, turn, 0)
    return finish(o, m) and [setattr(p, "use_smooth", True) for p in o.data.polygons]

def tube(x, y, z, r, h, m, r2=None, bevel=.002):
    bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, -y, z + h / 2)); o = bpy.context.object
    return finish(o, m, bevel, 3)

def rod(a, b, r, m):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=d.length, location=(a + b) / 2); o = bpy.context.object
    o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y")
    for p in o.data.polygons: p.use_smooth = True
    return finish(o, m)

def lathe(x, y, z, profile, m):
    pts = [(r, h) for r, h in profile]; v = []; f = []; n = 72
    for r, h in pts: v += [(math.cos(i * math.tau / n) * r, math.sin(i * math.tau / n) * r, h) for i in range(n)]
    for j in range(len(pts) - 1): f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    me = bpy.data.meshes.new("l"); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new("l", me); bpy.context.collection.objects.link(o)
    o.location = (x, -y, z); s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = 2
    for p in me.polygons: p.use_smooth = True
    return finish(o, m)

def shell(wall, floor, ceiling=None, skirting=None):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 3)); o = bpy.context.object; o.scale = (16, 8, 1); o.rotation_euler[0] = math.pi / 2; bpy.ops.object.transform_apply(location=False); finish(o, wall)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -6, 0)); o = bpy.context.object; o.scale = (16, 12, 1); bpy.ops.object.transform_apply(location=False); finish(o, floor)
    if skirting: box(0, 0, 0, 16, .014, .08, skirting, .002)

def planks(a, b, width=.14):
    random.seed(4); ms = [mat(f"plank{i}", [round(p + (q - p) * i / 5) for p, q in zip(a, b)], .42, .10, 7, bump=.12) for i in range(6)]
    for m in ms:  # stretch the grain along the board
        n, l = m.node_tree.nodes, m.node_tree.links; mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.35, 6, 1)
        t = next(x for x in n if x.type == "TEX_NOISE"); src = t.inputs["Vector"].links[0].from_socket; l.new(src, mp.inputs["Vector"]); l.new(mp.outputs["Vector"], t.inputs["Vector"])
    y = 0
    while y < 5.4:
        x = -5 - random.random() * 1.8
        while x < 5:
            length = random.uniform(1.3, 2.1); box(x + length / 2, y, -.02, length - .002, width - .002, .02, random.choice(ms), .0015); x += length
        y += width

def window_light(power, color=(1, .95, .88), x=-5.2, size=2.6, y=-2.6, z=2.1):
    bpy.ops.object.light_add(type="AREA", location=(x, y, z)); o = bpy.context.object; o.data.shape = "RECTANGLE"; o.data.size = size; o.data.size_y = 2.2; o.data.energy = power; o.data.color = color
    o.rotation_euler = (Vector((.4, 0, 1.2)) - o.location).to_track_quat("-Z", "Y").to_euler()

def top_light(power, w=7, z=5.6, y=-2.4, color=(1, .985, .96)):
    bpy.ops.object.light_add(type="AREA", location=(0, y, z)); o = bpy.context.object; o.data.shape = "RECTANGLE"; o.data.size = w; o.data.size_y = 2.4; o.data.energy = power; o.data.color = color
    o.rotation_euler = (Vector((0, 0, 1.6)) - o.location).to_track_quat("-Z", "Y").to_euler()

def books(x, y, z, count, seed):
    random.seed(seed); tones = [(196, 186, 168), (62, 66, 64), (150, 72, 50), (222, 214, 200), (96, 108, 104), (178, 146, 96)]
    for _ in range(count):
        w = random.uniform(.018, .042); h = random.uniform(.19, .27); box(x + w / 2, y, z, w, .16, h, mat("book", random.choice(tones), .7), .002); x += w + .001

def living():
    shell(mat("wall", (232, 227, 216), .9, bump=.05, scale=180), mat("under", (120, 90, 60)), skirting=mat("skirt", (238, 234, 225), .5)); planks((176, 139, 98), (204, 168, 124))
    cloth = mat("linen", (190, 181, 164), .95, .07, 420, bump=.5); dark = mat("walnut", (74, 50, 34), .45, .12, 9); brass = mat("brass", (176, 142, 84), .3, metal=1)
    x = -.25
    box(x, .16, .15, 2.16, .84, .16, cloth, .03)
    for s in (-1, 1): cushion(x + s * .5, .30, .27, 1.02, .74, .24, cloth)
    for s in (-1, 1): cushion(x + s * .5, .16, .40, 1.0, .24, .44, cloth, tilt=.12)
    for s in (-1, 1): box(x + s * 1.06, .14, .15, .16, .88, .45, cloth, .05)
    for sx in (-1, 1):
        for y in (.24, .92): tube(x + sx * .98, y, 0, .018, .15, dark, .024)
    cushion(x - .68, .36, .50, .46, .15, .42, mat("rust", (158, 84, 56), .95, .08, 300, bump=.4), tilt=.30, turn=.07)
    tube(1.32, .52, .44, .24, .025, dark); tube(1.32, .52, .02, .016, .43, dark); tube(1.32, .52, 0, .15, .02, dark)
    lathe(1.27, .52, .465, [(.001, 0), (.05, 0), (.075, .05), (.078, .10), (.045, .17), (.026, .20), (.032, .225)], mat("clay", (212, 203, 188), .75, .05, 60))
    tube(1.86, .42, 0, .14, .02, brass); rod((1.86, -.42, .02), (1.86, -.42, 1.46), .009, brass); tube(1.86, .42, 1.36, .20, .26, glow("shade", (245, 232, 205), .55), .15)
    box(-.1, .72, .001, 3.0, 1.7, .012, mat("rug", (214, 206, 190), 1, .10, 260, bump=.9), .005)
    window_light(330); top_light(150)

def bedroom():
    shell(mat("wall", (196, 201, 188), .92, bump=.05, scale=180), mat("under", (120, 90, 60)), skirting=mat("skirt", (232, 232, 222), .5)); planks((150, 116, 82), (178, 143, 104))
    oak = mat("oak", (182, 146, 104), .5, .10, 10); white = mat("cotton", (238, 235, 227), .95, .03, 300, bump=.4); sheet = mat("duvet", (222, 214, 200), .97, .05, 240, bump=.5)
    box(0, .10, 0, 1.5, 1.86, .14, mat("plinth", (92, 68, 46), .6), .004); box(0, .03, .12, 1.72, .05, .82, oak, .012); box(0, .08, .14, 1.66, 2.0, .18, oak, .015)
    cushion(0, .10, .28, 1.62, 1.96, .26, white)
    for s in (-1, 1): cushion(s * .39, .13, .50, .70, .20, .42, white, tilt=.38)
    for s in (-1, 1): cushion(s * .36, .30, .50, .60, .17, .36, mat("sage", (128, 138, 118), .95, .06, 300, bump=.4) if s < 0 else sheet, tilt=.42)
    cushion(0, .66, .36, 1.82, 1.5, .27, sheet)
    for s in (-1, 1):
        box(s * 1.24, .05, .30, .46, .38, .20, oak, .008)
        for a in (-.19, .19): rod((s * 1.24 + a, -.38, 0), (s * 1.24 + a, -.38, .30), .012, oak)
        lathe(s * 1.24, .24, .50, [(.001, 0), (.06, 0), (.075, .05), (.05, .12), (.018, .17), (.014, .20)], mat("lamp", (206, 196, 178), .6)); tube(s * 1.24, .24, .68, .13, .18, glow("shade", (246, 232, 206), .7), .10)
    books(-1.40, .1, .50, 0, 1)
    window_light(330, (1, .96, .9)); top_light(140)

def study():
    shell(mat("wall", (214, 200, 182), .92, bump=.05, scale=180), mat("under", (90, 62, 40)), skirting=mat("skirt", (226, 214, 198), .5)); planks((116, 82, 54), (142, 104, 70))
    wood = mat("walnut", (104, 70, 46), .42, .14, 9); steel = mat("steel", (40, 41, 42), .45, metal=.6); leather = mat("leather", (62, 46, 36), .5, .08, 90, bump=.3)
    box(-.05, .06, .71, 1.5, .66, .03, wood, .004)
    for sx in (-1, 1):
        for y in (.12, .66): rod((-.05 + sx * .70, -y, 0), (-.05 + sx * .70, -y, .71), .013, steel)
        rod((-.05 + sx * .70, -.12, .06), (-.05 + sx * .70, -.66, .06), .010, steel)
    books(-.74, .1, .74, 6, 5); box(.28, .30, .74, .34, .24, .012, mat("note", (228, 220, 206), .8), .002)
    tube(.52, .22, .74, .075, .018, steel); rod((.52, -.22, .75), (.60, -.22, 1.04), .007, steel); rod((.60, -.22, 1.04), (.38, -.26, 1.13), .007, steel); tube(.36, .27, 1.06, .075, .09, steel, .03)
    x, y = -.02, .98
    cushion(x, y - .22, .43, .48, .46, .08, leather); cushion(x, y + .22, .56, .46, .07, .30, leather, tilt=-.12)
    for sx in (-1, 1): rod((x + sx * .21, -(y - .18), .44), (x + sx * .24, -(y - .20), 0), .011, steel); rod((x + sx * .20, -(y + .25), .80), (x + sx * .24, -(y + .22), 0), .011, steel)
    box(1.30, .05, 0, .5, .34, .62, wood, .006); books(1.09, .1, .62, 9, 8)
    window_light(300, (1, .93, .84)); top_light(110)

def office():
    shell(mat("wall", (226, 227, 225), .9, bump=.04, scale=180), mat("carpet", (112, 116, 118), 1, .14, 300, bump=.9), skirting=mat("skirt", (92, 95, 97), .5))
    oak = mat("oak", (190, 158, 118), .5, .08, 10); black = mat("black", (32, 33, 34), .45, metal=.4); wool = mat("wool", (58, 82, 108), .97, .08, 340, bump=.5)
    box(-.35, .04, .16, 2.4, .44, .52, oak, .004)
    for i in range(1, 4): box(-1.55 + i * .6, .475, .17, .004, .006, .50, black, 0.001)
    for s in (-1, 1): box(-.35 + s * 1.05, .08, 0, .04, .36, .16, black, .003)
    books(-1.42, .16, .68, 8, 11); lathe(.55, .26, .68, [(.001, 0), (.07, 0), (.10, .06), (.10, .14), (.06, .20), (.055, .22)], mat("pot", (44, 46, 48), .5))
    random.seed(9); stem = mat("stem", (104, 92, 62), .8); leaf = mat("leaf", (92, 112, 80), .6, .12, 30)
    for i in range(9):
        a = random.uniform(0, math.tau); r = random.uniform(.06, .20); top = (.55 + math.cos(a) * r, -.26 - abs(math.sin(a)) * r * .7, .68 + random.uniform(.38, .62)); rod((.55, -.26, .88), top, .003, stem)
        for k in range(5):
            t = .45 + k * .13; p = Vector((.55, -.26, .88)).lerp(Vector(top), t); bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1, location=p + Vector((random.uniform(-.03, .03), random.uniform(-.03, .03), .01))); o = bpy.context.object; o.scale = (.034, .004, .016); o.rotation_euler = (random.uniform(-.6, .6), random.uniform(-1, 1), random.uniform(-1, 1)); finish(o, leaf)
    x = 1.72; cushion(x, .42, .32, .70, .68, .20, wool); cushion(x, .30, .44, .70, .18, .42, wool, tilt=.16)
    for sx in (-1, 1): box(x + sx * .37, .34, .30, .09, .72, .30, wool, .035); [rod((x + sx * .33, -yy, 0), (x + sx * .31, -yy, .34), .012, black) for yy in (.40, 1.0)]
    top_light(420, 6, 4.6, color=(1, 1, 1)); window_light(160, (.94, .97, 1))

def gallery():
    shell(mat("wall", (240, 239, 235), .92, bump=.03, scale=180), mat("floor", (178, 175, 169), .28, .05, 3, bump=.03))
    box(0, 0, 0, 16, .004, .012, mat("gap", (70, 70, 68)), 0)
    box(1.75, 1.35, .37, 1.7, .44, .07, mat("bench", (186, 152, 110), .45, .10, 9), .005)
    for s in (-1, 1): box(1.75 + s * .66, 1.39, 0, .05, .36, .37, mat("leg", (36, 36, 36), .5), .003)
    top_light(1050, 9, 6.6, -3.0); window_light(120, (1, 1, 1))

def concrete():
    w = mat("concrete", (168, 166, 161), .8, .10, 1.7, bump=.18); shell(w, mat("floor", (120, 118, 114), .35, .10, 2.2, bump=.05))
    seam = mat("seam", (112, 110, 106), .9); hole = mat("hole", (72, 70, 67), .9)
    for i in range(-4, 5): box(.9 + i * 1.8, 0, 0, .007, .0025, 6, seam, 0)
    for z in (.9, 1.8, 2.7, 3.6, 4.5): box(0, 0, z, 16, .0025, .007, seam, 0)
    for i in range(-4, 5):
        for dx in (.35, 1.45):
            for z in (.45, 1.35, 2.25, 3.15, 4.05):
                bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.014, depth=.004, location=(.9 + i * 1.8 + dx, -.001, z), rotation=(math.pi / 2, 0, 0)); finish(bpy.context.object, hole)
    ply = mat("ply", (160, 120, 80), .45, .12, 9); steel = mat("steel", (46, 46, 47), .35, metal=.8); x, y = 2.55, .95
    cushion(x, y - .22, .42, .50, .48, .045, ply); cushion(x, y - .30, .60, .48, .04, .26, ply, tilt=.16)
    for sx in (-1, 1): rod((x + sx * .20, -(y + .18), .42), (x + sx * .25, -(y + .22), 0), .009, steel); rod((x + sx * .20, -(y - .16), .42), (x + sx * .25, -(y - .24), 0), .009, steel); rod((x + sx * .16, -(y - .16), .43), (x + sx * .16, -(y - .26), .72), .008, steel)
    window_light(620, (1, .97, .92), x=-6.5, size=3.4, z=3.2); top_light(560, 8, 6.4, -2.8)

for name, (w, h, bottom) in VIEWS.items():
    if only and name not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; globals()[name]()
    world = bpy.data.worlds.new("w"); s.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs[0].default_value = (.9, .93, 1, 1); world.node_tree.nodes["Background"].inputs[1].default_value = .22
    d, eye = 7.5 if w < 6 else 11, 1.45
    cam = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", cam); bpy.context.collection.objects.link(o); s.camera = o
    o.location = (0, -d, eye); o.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_width = 36; cam.lens = 36 * d / w; cam.shift_y = (bottom + h / 2 - eye) / w
    r = s.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y = (900, 600) if draft else (1800, 1200); r.film_transparent = False
    s.cycles.samples = 40 if draft else 110; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
    try:
        p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices(); [setattr(x, "use", True) for x in p.devices]; s.cycles.device = "GPU"
    except Exception as error: print("CPU render:", error)
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = .55
    r.image_settings.file_format = "WEBP"; r.image_settings.quality = 95; r.dither_intensity = 1.5; r.filepath = f"{out}/{name}.webp"; bpy.ops.render.render(write_still=True); print("DONE", name)
