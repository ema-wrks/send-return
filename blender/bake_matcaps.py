# Bakes the Send/Return material atlas: eight real Cycles materials, each an orthographic sphere (a matcap),
# lit by its own studio rig, packed 4x2 into atlas.png (lossless 8-bit, dithered).
#   run:  Blender -b -P bake_matcaps.py          (CPU, all cores: about an hour at the defaults; QUICK=1 for a 3-tile preview)
#   env overrides: TILE, SS, SAMPLES, DITHER; ONLY=chrome_dark,satin renders just those tiles and writes atlas_test.png
# Tiles (row 0 on top): chrome-dark, slime, water, sand / glitter-flake, plate, chrome-light, satin-silver
# TILE must be a power of two: the app mipmaps the atlas, and power-of-two tiles keep every mip level from mixing neighbours.
import bpy, os, math, zlib, struct
import numpy as np

OUT = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.getcwd()   # tiles + atlas.png land next to this script
QUICK = bool(os.environ.get('QUICK'))
ONLY = [n for n in os.environ.get('ONLY', '').split(',') if n]
TILE = int(os.environ.get('TILE', 128 if QUICK else 1024))
SS = int(os.environ.get('SS', 3))                  # each tile is rendered at TILE*SS and box-filtered down
SAMPLES = int(os.environ.get('SAMPLES', 24 if QUICK else 160))
assert TILE & (TILE - 1) == 0, 'TILE must be a power of two'

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
try:
    sc.cycles.device = 'CPU'
except Exception:
    pass
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = TILE * SS
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.image_settings.color_depth = '16'   # keep precision until the final dithered 8-bit atlas
sc.render.dither_intensity = 0
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'

w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True

def set_world(stops):
    """Vertical sky from a ColorRamp on the world direction's Z. stops: [(z, (r,g,b))]; the first stop is the ground
    (z<0 clamps to it), so give it a hair of separation from the horizon stop to get a hard horizon."""
    nt = w.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputWorld'); bgn = nt.nodes.new('ShaderNodeBackground'); tc = nt.nodes.new('ShaderNodeTexCoord')
    sp = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], r.inputs['Fac'])
    nt.links.new(r.outputs['Color'], bgn.inputs['Color']); nt.links.new(bgn.outputs[0], o.inputs[0])
    r.color_ramp.interpolation = 'LINEAR'
    while len(r.color_ramp.elements) < len(stops): r.color_ramp.elements.new(0.5)
    for el, (z, c) in zip(r.color_ramp.elements, stops):
        el.position = z; el.color = (c[0], c[1], c[2], 1)

WORLDS = {
    'A': [(0.0, (0.012, 0.013, 0.016)), (0.001, (0.012, 0.013, 0.016))],
    # dark cinematic: black ground, a white-hot horizon line, a fast fall to a near-black zenith
    'B': [(0.0, (0.0, 0.0, 0.0)), (0.012, (1.6, 1.6, 1.7)), (0.07, (0.12, 0.12, 0.13)), (1.0, (0.012, 0.012, 0.014))],
    # pale studio: dark floor, bright horizon, light-grey sky
    'C': [(0.0, (0.02, 0.02, 0.022)), (0.012, (1.1, 1.1, 1.12)), (0.25, (0.7, 0.7, 0.72)), (1.0, (0.4, 0.4, 0.42))],
}

cam_d = bpy.data.cameras.new('C'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 2.0
cam = bpy.data.objects.new('C', cam_d); sc.collection.objects.link(cam)
cam.location = (0, -8, 0); cam.rotation_euler = (math.radians(90), 0, 0); sc.camera = cam

tgt = bpy.data.objects.new('T', None); sc.collection.objects.link(tgt)
RIGS = {}

def aim(o, axis='TRACK_NEGATIVE_Z'):
    c = o.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = axis; c.up_axis = 'UP_Y'

def softbox(rig, name, loc, size, energy, color=(1, 1, 1), shape='RECTANGLE', camera_visible=True):
    ld = bpy.data.lights.new(name, 'AREA'); ld.shape = shape
    ld.size = size[0]
    if shape == 'RECTANGLE': ld.size_y = size[1]
    ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    aim(o)
    o.visible_camera = camera_visible
    RIGS.setdefault(rig, []).append(o)
    return o

black = bpy.data.materials.new('flag'); black.use_nodes = True
pb = next(n for n in black.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
pb.inputs['Base Color'].default_value = (0, 0, 0, 1); pb.inputs['Roughness'].default_value = 1.0
def flag(rig, name, loc, size):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = (size[0], size[1], 1)
    o.data.materials.append(black); aim(o, 'TRACK_Z'); o.visible_camera = False
    RIGS.setdefault(rig, []).append(o); return o

# rig A: the soft studio used by the diffuse / dielectric materials
softbox('A', 'key',   (-3.6, -3.2, 3.4), (3.2, 3.2), 900, (1.0, 0.97, 0.94))
softbox('A', 'strip', ( 4.2, -1.6, 0.8), (0.7, 4.0), 700, (0.88, 0.94, 1.0))
softbox('A', 'top',   ( 0.0, -0.6, 5.2), (5.0, 2.2), 260)
softbox('A', 'rim',   ( 0.5,  3.4,-1.8), (4.0, 0.9), 240, (1.0, 0.92, 0.85))
softbox('A', 'wall_b',( 0.0,  6.0, 1.5), (9.0, 5.0),  70, (0.85, 0.9, 1.0))
softbox('A', 'wall_l',(-6.0,  0.5, 0.5), (6.0, 6.0),  45, (1.0, 0.95, 0.9))
softbox('A', 'wall_r',( 6.0,  0.5,-1.0), (6.0, 6.0),  35, (0.9, 0.95, 1.0))
softbox('A', 'front', ( 0.0, -7.0, 0.8), (9.0, 6.0),  55, (0.95, 0.97, 1.0), camera_visible=False)
softbox('A', 'fill',  (-4.2, -3.8,-2.6), (3.0, 3.0), 120, (0.9, 0.95, 1.0))

# rig B: dark cinematic chrome — black voids, hard white strips
softbox('B', 'strip_v', (-3.2, -2.2, 0.3), (0.55, 7.0), 2400)
softbox('B', 'strip_h', ( 0.3, -2.4, 3.3), (6.0, 0.55), 2400)
softbox('B', 'ball',    ( 3.3, -3.2, 2.4), (2.4, 2.4), 1500, shape='SQUARE')
softbox('B', 'strip_r', ( 3.6, -0.8,-1.6), (0.4, 4.0), 1300, (0.9, 0.95, 1.0))
softbox('B', 'rim_b',   ( 0.0,  3.5,-1.0), (6.0, 0.6),  900)
softbox('B', 'dim',     ( 0.0, -7.0, 0.0), (6.0, 4.0),   14, camera_visible=False)

# rig C: light-grey studio broken up by black flags — pale chrome with black pockets
softbox('C', 'wall_b', ( 0.0,  6.0, 1.0), (10., 7.0), 160)
softbox('C', 'top',    ( 0.0, -1.0, 5.2), (7.0, 5.0), 230)
softbox('C', 'wall_l', (-6.0,  0.0, 0.5), (7.0, 7.0),  95)
softbox('C', 'wall_r', ( 6.0,  0.0,-0.5), (7.0, 7.0),  95)
softbox('C', 'front',  ( 0.0, -7.0, 0.5), (10., 7.0), 120, camera_visible=False)
flag('C', 'f1', (-2.6, -1.8, 1.0), (1.3, 3.0))
flag('C', 'f2', ( 2.5, -2.4,-0.4), (1.0, 3.4))
flag('C', 'f3', ( 0.6, -1.2, 3.0), (3.2, 0.9))
flag('C', 'f4', (-0.8,  2.8,-2.2), (3.0, 1.0))

def show_rig(name):
    set_world(WORLDS[name])
    for r, objs in RIGS.items():
        for o in objs:
            o.hide_render = (r != name)

def setp(p, **kw):
    for k, v in kw.items():
        n = k.replace('_', ' ')
        if n in p.inputs: p.inputs[n].default_value = v
        else: print('missing input', n)
def mat(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); setp(p, **kw); return m

# name, material, rig, exposure
TILES = [
    ('chrome_dark',  dict(Base_Color=(0.96, 0.96, 0.98, 1), Metallic=1.0, Roughness=0.02), 'B', 0.0),
    ('slime',   dict(Base_Color=(0.92, 0.92, 0.92, 1), Roughness=0.16, Subsurface_Weight=0.85, Subsurface_Scale=0.35,
                     Coat_Weight=1.0, Coat_Roughness=0.025, Sheen_Weight=0.25), 'A', -2.3),
    ('water',   dict(Base_Color=(0, 0, 0, 1), Roughness=0.02, IOR=1.333, Specular_IOR_Level=0.5), 'A', 0.0),
    ('sand',    dict(Base_Color=(0.88, 0.88, 0.88, 1), Roughness=0.78, Specular_IOR_Level=0.35), 'A', -2.5),
    ('glitter', dict(Base_Color=(1, 1, 1, 1), Metallic=1.0, Roughness=0.085), 'A', 0.0),
    ('plate',   dict(Base_Color=(0.03, 0.03, 0.032, 1), Roughness=0.2, Coat_Weight=0.6, Coat_Roughness=0.08, Specular_IOR_Level=0.6), 'A', 0.0),
    ('chrome_light', dict(Base_Color=(0.96, 0.96, 0.98, 1), Metallic=1.0, Roughness=0.025), 'C', -0.3),
    ('satin',   dict(Base_Color=(0.9, 0.9, 0.92, 1), Metallic=1.0, Roughness=0.3), 'C', -0.2),
]

bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1.0, location=(0, 0, 0))
ball = bpy.context.active_object
bpy.ops.object.shade_smooth()

tiles = []
for name, kw, rig, ev in TILES:
    if (QUICK and name not in ('chrome_dark', 'chrome_light', 'satin')) or (ONLY and name not in ONLY):
        tiles.append(np.zeros((TILE, TILE, 3), dtype=np.float32)); continue
    show_rig(rig)
    ball.data.materials.clear(); ball.data.materials.append(mat(name, **kw))
    path = os.path.join(OUT, f'tile_{name}.png')
    sc.render.filepath = path; sc.view_settings.exposure = ev
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'                     # 16-bit PNGs load as float: read the stored values, untransformed
    buf = np.empty(TILE * SS * TILE * SS * 4, dtype=np.float32); img.pixels.foreach_get(buf)
    a = buf.reshape(TILE * SS, TILE * SS, 4)[:, :, :3]
    a = a.reshape(TILE, SS, TILE, SS, 3).mean(axis=(1, 3))
    tiles.append(a); bpy.data.images.remove(img)
    print('baked', name, 'mean', float(a.mean()))

def extend_rim(a):
    """The app samples a tile only inside radius 0.97 of the sphere. Outside the sphere the render shows the backdrop, which the
    coarser mip levels would average into the rim. Past r = 0.975, repeat the colour found at r = 0.965 along the same direction, so
    every mip level of the rim keeps the rim's own colour. (Nothing the app samples at full resolution changes.)"""
    n = a.shape[0]
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    u, v = (xx + .5) / n * 2 - 1, (yy + .5) / n * 2 - 1
    r = np.sqrt(u * u + v * v); m = r > .975
    k = .965 / r[m]
    sx, sy = (u[m] * k + 1) / 2 * n - .5, (v[m] * k + 1) / 2 * n - .5
    x0, y0 = np.clip(np.floor(sx).astype(int), 0, n - 2), np.clip(np.floor(sy).astype(int), 0, n - 2)
    fx, fy = (sx - x0)[:, None], (sy - y0)[:, None]
    out = a.copy()
    out[m] = (a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy) + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy)
    return out

def write_png(path, rgb):
    """8-bit RGB PNG, rows top-first, with libpng's adaptive filter choice per row (smallest sum of |filtered bytes|)."""
    h, w, _ = rgb.shape; a = rgb.astype(np.int16)
    left = np.zeros_like(a); left[:, 1:] = a[:, :-1]
    up = np.zeros_like(a); up[1:] = a[:-1]
    ul = np.zeros_like(a); ul[1:, 1:] = a[:-1, :-1]
    p = left + up - ul; pa, pb, pc = np.abs(p - left), np.abs(p - up), np.abs(p - ul)
    paeth = np.where((pa <= pb) & (pa <= pc), left, np.where(pb <= pc, up, ul))
    cands = [((c) & 0xff).astype(np.uint8).reshape(h, w * 3) for c in (a, a - left, a - up, a - (left + up) // 2, a - paeth)]
    score = np.stack([np.minimum(c, 256 - c.astype(np.int16)).sum(axis=1) for c in cands])
    best = score.argmin(axis=0)
    rows = np.empty((h, w * 3 + 1), np.uint8); rows[:, 0] = best
    for f in range(5): rows[best == f, 1:] = cands[f][best == f]
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as fh:
        fh.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                 + chunk(b'IDAT', zlib.compress(rows.tobytes(), 9)) + chunk(b'IEND', b''))

COLS = 4
atlas = np.zeros((TILE * 2, TILE * COLS, 3), dtype=np.float32)      # rows top-first, as the PNG stores them
for t, a in enumerate(tiles):
    col, row_from_top = t % COLS, t // COLS
    atlas[row_from_top * TILE:(row_from_top + 1) * TILE, col * TILE:(col + 1) * TILE] = extend_rim(a[::-1])   # Blender's rows are bottom-first
# triangular dither of one 8-bit step, so smooth chrome gradients do not band
rng = np.random.default_rng(7)
d = (rng.random(atlas.shape, dtype=np.float32) - rng.random(atlas.shape, dtype=np.float32)) * float(os.environ.get('DITHER', 1))
q = np.clip(np.floor(atlas * 255 + .5 + d), 0, 255).astype(np.uint8)
path = os.path.join(OUT, 'atlas_quick.png' if QUICK else 'atlas_test.png' if ONLY else 'atlas.png')
write_png(path, q)
print('wrote', path, q.shape, os.path.getsize(path), 'bytes')
if not (QUICK or ONLY):
    # proto/atlas.rgb: the same atlas at 1024x512 (box-filtered), raw RGB top-first, for the JS prototypes
    f = TILE // 256
    small = atlas.reshape(512, f, 1024, f, 3).mean(axis=(1, 3))
    rgb = os.path.join(OUT, '..', 'proto', 'atlas.rgb')
    open(rgb, 'wb').write(np.clip(np.floor(small * 255 + .5), 0, 255).astype(np.uint8).tobytes())
    print('wrote', rgb)
