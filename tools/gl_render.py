#!/usr/bin/env python3
# Render the REAL Send/Return shaders headlessly (macOS OpenGL via CGL, ES->3.30 source conversion) and write PNG contact sheets.
# usage: gl_render.py out.png spec.json     spec = [{"mat":2,"params":{...},"pattern":{...}}, ...]  (material program only)
import ctypes, json, sys, struct, zlib, math, random, os
from ctypes import c_int, c_uint, c_float, c_void_p, c_char_p, byref, POINTER, create_string_buffer
GL = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/OpenGL.framework/OpenGL')
def fn(name, res, *args):
    f = getattr(GL, name); f.restype = res; f.argtypes = list(args); return f
attrs = (c_int * 8)(99, 0x3200, 73, 0, 0, 0, 0, 0); pix = c_void_p(); npix = c_int()
assert GL.CGLChoosePixelFormat(attrs, byref(pix), byref(npix)) == 0 and pix
ctx = c_void_p(); assert GL.CGLCreateContext(pix, None, byref(ctx)) == 0; GL.CGLSetCurrentContext(ctx)
glCreateShader = fn('glCreateShader', c_uint, c_uint); glCreateProgram = fn('glCreateProgram', c_uint)
glShaderSource = fn('glShaderSource', None, c_uint, c_int, POINTER(c_char_p), POINTER(c_int)); glCompileShader = fn('glCompileShader', None, c_uint)
glAttachShader = fn('glAttachShader', None, c_uint, c_uint); glLinkProgram = fn('glLinkProgram', None, c_uint); glUseProgram = fn('glUseProgram', None, c_uint)
glGetUniformLocation = fn('glGetUniformLocation', c_int, c_uint, c_char_p)
u1f = fn('glUniform1f', None, c_int, c_float); u1i = fn('glUniform1i', None, c_int, c_int); u2f = fn('glUniform2f', None, c_int, c_float, c_float)
u3fv = fn('glUniform3fv', None, c_int, c_int, POINTER(c_float)); u4fv = fn('glUniform4fv', None, c_int, c_int, POINTER(c_float)); um3 = fn('glUniformMatrix3fv', None, c_int, c_int, c_int, POINTER(c_float))
glGenTextures = fn('glGenTextures', None, c_int, POINTER(c_uint)); glBindTexture = fn('glBindTexture', None, c_uint, c_uint); glActiveTexture = fn('glActiveTexture', None, c_uint)
glTexImage2D = fn('glTexImage2D', None, c_uint, c_int, c_int, c_int, c_int, c_int, c_uint, c_uint, c_void_p); glTexParameteri = fn('glTexParameteri', None, c_uint, c_uint, c_int)
glGenFramebuffers = fn('glGenFramebuffers', None, c_int, POINTER(c_uint)); glBindFramebuffer = fn('glBindFramebuffer', None, c_uint, c_uint); glFramebufferTexture2D = fn('glFramebufferTexture2D', None, c_uint, c_uint, c_uint, c_uint, c_int)
glGenVertexArrays = fn('glGenVertexArrays', None, c_int, POINTER(c_uint)); glBindVertexArray = fn('glBindVertexArray', None, c_uint)
glViewport = fn('glViewport', None, c_int, c_int, c_int, c_int); glDrawArrays = fn('glDrawArrays', None, c_uint, c_int, c_int); glReadPixels = fn('glReadPixels', None, c_int, c_int, c_int, c_int, c_uint, c_uint, c_void_p)
glClearColor = fn('glClearColor', None, c_float, c_float, c_float, c_float); glClear = fn('glClear', None, c_uint)
glGetShaderiv = fn('glGetShaderiv', None, c_uint, c_uint, POINTER(c_int)); glGetShaderInfoLog = fn('glGetShaderInfoLog', None, c_uint, c_int, c_void_p, c_char_p); glGetProgramiv = fn('glGetProgramiv', None, c_uint, c_uint, POINTER(c_int)); glGetProgramInfoLog = fn('glGetProgramInfoLog', None, c_uint, c_int, c_void_p, c_char_p)
glEnable = fn('glEnable', None, c_uint); glDisable = fn('glDisable', None, c_uint)

def build(vs, fs):
    ids = []
    for kind, src in ((0x8B31, vs), (0x8B30, fs)):
        sh = glCreateShader(kind); s = src.replace('#version 300 es', '#version 330 core', 1).encode(); buf = c_char_p(s); ln = c_int(len(s))
        glShaderSource(sh, 1, byref(buf), byref(ln)); glCompileShader(sh); ok = c_int(); glGetShaderiv(sh, 0x8B81, byref(ok))
        if not ok.value:
            log = create_string_buffer(8192); glGetShaderInfoLog(sh, 8192, None, log); sys.exit('compile failed: ' + log.value.decode())
        ids.append(sh)
    p = glCreateProgram(); [glAttachShader(p, i) for i in ids]; glLinkProgram(p); ok = c_int(); glGetProgramiv(p, 0x8B82, byref(ok))
    if not ok.value:
        log = create_string_buffer(8192); glGetProgramInfoLog(p, 8192, None, log); sys.exit('link failed: ' + log.value.decode())
    return p

def png(path, W, H, rgb):
    def chunk(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    raw = b''.join(b'\x00' + rgb[y * W * 3:(y + 1) * W * 3] for y in range(H))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))

progs = json.load(open('/tmp/sr-shaders.json')); spec = json.load(open(sys.argv[2])); out = sys.argv[1]
N = spec.get('size', 400); items = spec['items']
vao = c_uint(); glGenVertexArrays(1, byref(vao)); glBindVertexArray(vao)
mat_prog = build(progs['material']['vs'], progs['material']['fs'])
part_prog = build(progs['particle']['vs'], progs['particle']['fs'])
glDrawArraysP = glDrawArrays
S_TEX = 128
states = {}
for nm in ('tight', 'loose', 'cells'):
    d = open('/tmp/state_%s.bin' % nm, 'rb').read(); t = c_uint(); glGenTextures(1, byref(t)); glActiveTexture(0x84C1); glBindTexture(0x0DE1, t)
    glTexImage2D(0x0DE1, 0, 0x8814, S_TEX, S_TEX, 0, 0x1908, 0x1406, d)
    for pn, v in ((0x2801, 0x2600), (0x2800, 0x2600), (0x2802, 0x812F), (0x2803, 0x812F)): glTexParameteri(0x0DE1, pn, v)
    states[nm] = t
# atlas as the app uploads it: UNPACK_FLIP_Y => first row is the bottom of the image
atlas = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'proto', 'atlas.rgb'), 'rb').read(); AW, AH = 1024, 512
flipped = b''.join(atlas[(AH - 1 - y) * AW * 3:(AH - y) * AW * 3] for y in range(AH))
tex = c_uint(); glGenTextures(1, byref(tex)); glActiveTexture(0x84C3); glBindTexture(0x0DE1, tex)
glTexImage2D(0x0DE1, 0, 0x8051, AW, AH, 0, 0x1907, 0x1401, flipped)
for pn, v in ((0x2801, 0x2601), (0x2800, 0x2601), (0x2802, 0x812F), (0x2803, 0x812F)): glTexParameteri(0x0DE1, pn, v)
rt = c_uint(); glGenTextures(1, byref(rt)); glActiveTexture(0x84C0); glBindTexture(0x0DE1, rt)
glTexImage2D(0x0DE1, 0, 0x8814, N, N, 0, 0x1908, 0x1406, None)
for pn, v in ((0x2801, 0x2600), (0x2800, 0x2600)): glTexParameteri(0x0DE1, pn, v)
fbo = c_uint(); glGenFramebuffers(1, byref(fbo)); glBindFramebuffer(0x8D40, fbo); glFramebufferTexture2D(0x8D40, 0x8CE0, 0x0DE1, rt, 0); glViewport(0, 0, N, N)

PAL = [(.03, .03, .035), (.79, .72, .61), (.56, .61, .65), (.71, .46, .30), (1, .945, .87)]
DEF = dict(amp=.9, thick=1, gloss=.7, glow=.85, ripple=.8, trans=.6, flow=1, outline=0, contrast=1, pool=.4, prism=.6, wobble=1.4, free=.45, envmix=.35, hue=0)
sheet_cols = spec.get('cols', 4); rows = (len(items) + sheet_cols - 1) // sheet_cols; SW, SH = sheet_cols * N + (sheet_cols + 1) * 2, rows * N + (rows + 1) * 2
sheet = bytearray([20]) * (SW * SH * 3)
for k, it in enumerate(items):
    P = dict(DEF); P.update(it.get('params', {})); pat = dict(n=4.5, m=7.5, fam=0, sgn=-1, wa=1.8, wb=2, ph1=.7, ph2=2.1, nmix=4, shape=0, edge=0, harm=0, symN=5); pat.update(it.get('pattern', {}))
    def set_common(prog, ofs_state=False):
        glUseProgram(prog); L = lambda nme: glGetUniformLocation(prog, nme.encode())
        u1i(L('u_shape'), pat['shape']); u1i(L('u_fam'), pat['fam']); u1f(L('u_n'), pat['n']); u1f(L('u_m'), pat['m'])
        u2f(L('u_ext'), pat.get('ext', 1), pat.get('ext', 1)); u2f(L('u_ms'), 1, 1); u1f(L('u_R'), math.sqrt(2)); u1f(L('u_fill'), pat.get('fill', 0)); u1f(L('u_sgn'), pat['sgn']); u1f(L('u_wa'), pat['wa']); u1f(L('u_wb'), pat['wb'])
        u1f(L('u_ph1'), pat['ph1']); u1f(L('u_ph2'), pat['ph2']); u1i(L('u_nmix'), pat['nmix']); u1f(L('u_edge'), pat['edge']); u1f(L('u_harm'), pat['harm']); u1f(L('u_symN'), pat['symN'])
        u1f(L('u_wtime'), 0); u1f(L('u_warp'), 0); u1f(L('u_wscale'), 4)
        random.seed(pat.get('seed', 5)); mix = [v for _ in range(6) for v in (random.choice([-2, -1, 0, 1, 2]), random.choice([-2, -1, 0, 1, 2]), random.uniform(.35, 1), random.uniform(-1, 1))]
        u4fv(L('u_mix'), 6, (c_float * 24)(*mix))
        pal_ = it.get('pal'); PALX = [tuple(int(h[i:i+2], 16) / 255 for i in (1, 3, 5)) for h in pal_] if pal_ else PAL
        u3fv(L('u_pal'), 5, (c_float * 15)(*[c for p in PALX for c in p]))
        u1f(L('u_rot'), 0); u1f(L('u_tilt'), 0); u1f(L('u_envmix'), P['envmix']); u1f(L('u_time'), P.get('t', 2.2)); u1f(L('u_phase'), P.get('phase', .6))
        glActiveTexture(0x84C3); glBindTexture(0x0DE1, tex); u1i(L('u_mc'), 3)
        return L
    L = set_common(mat_prog)
    um3(L('u_H'), 1, 0, (c_float * 9)(1, 0, 0, 0, 1, 0, 0, 0, 1))
    u1i(L('u_mat'), it['mat'] if 'kind' not in it else it.get('backdrop', 0)); u1i(L('u_colMode'), P.get('colMode', 0))
    for nme in ('amp', 'thick', 'gloss', 'glow', 'ripple', 'trans', 'flow', 'outline', 'contrast', 'pool', 'prism', 'wobble', 'free'): u1f(L('u_' + nme), P[nme])
    u1f(L('u_pxs'), P.get('pxs', .5)); u1f(L('u_rings'), P.get('rings', 30))
    sp = it.get('splashes', []); A = [0.0] * 64; B = [0.0] * 64
    for i, e in enumerate(sp): A[i*4:i*4+4] = e[0:4]; B[i*4:i*4+2] = e[4:6]
    u1i(L('u_nspl'), len(sp)); u4fv(L('u_spl'), 16, (c_float * 64)(*A)); u4fv(L('u_spl2'), 16, (c_float * 64)(*B))
    glClearColor(0, 0, 0, 1); glClear(0x4000); glDrawArrays(0x0004, 0, 3)
    if 'kind' in it:
        Lp = set_common(part_prog)
        glActiveTexture(0x84C1); glBindTexture(0x0DE1, states[it.get('state', 'tight')]); u1i(Lp('u_state'), 1); u1i(Lp('u_S'), S_TEX); u1i(Lp('u_kind'), it['kind'])
        um3(Lp('u_Hinv'), 1, 0, (c_float * 9)(3.2, 0, 0, 0, 3.2, 0, 0, 0, 3.2))
        u1f(Lp('u_psz'), P.get('psz', 2.0)); u1f(Lp('u_sparkle'), P.get('sparkle', .6)); u1f(Lp('u_glow'), P['glow']); u1f(Lp('u_gloss'), P['gloss']); u1f(Lp('u_phase'), P.get('phase', .6)); u1f(Lp('u_rock'), P.get('rock', .35)); u1f(Lp('u_pnorm'), P.get('pnorm', 1)); u1f(Lp('u_prism'), P['prism'])
        glEnable(0x8642); glEnable(0x0BE2)
        fnb = fn('glBlendFunc', None, c_uint, c_uint); fnb(0x0001, 0x0001) if it['kind'] == 1 else fnb(0x0302, 0x0303)
        glDrawArrays(0x0000, 0, it.get('count', S_TEX * S_TEX)); glDisable(0x0BE2)
    buf = (c_float * (N * N * 4))(); glReadPixels(0, 0, N, N, 0x1908, 0x1406, buf)
    ox, oy = 2 + (k % sheet_cols) * (N + 2), 2 + (k // sheet_cols) * (N + 2)
    for y in range(N):
        row = bytearray(N * 3)
        for x in range(N):
            i = ((N - 1 - y) * N + x) * 4
            for c in range(3):
                v = max(buf[i + c], 0.0); v = v / (1 + max(v - .8, 0) * .7); row[x * 3 + c] = min(255, int(v * 255 + .5))
        sheet[((oy + y) * SW + ox) * 3:((oy + y) * SW + ox + N) * 3] = row
png(out, SW, SH, bytes(sheet)); print('wrote', out, SW, SH)
