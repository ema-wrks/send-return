#!/usr/bin/env python3
# Compile + link every Send/Return program with macOS's own GLSL compiler (OpenGL.framework, headless CGL context).
# The sources are ES 3.00; they are converted to desktop 3.30, which catches undeclared identifiers, type errors and
# vertex/fragment varying mismatches (it is more lenient than ES about implicit int->float, so it is a floor, not a ceiling).
import ctypes, json, sys
from ctypes import c_int, c_uint, c_void_p, c_char_p, byref, POINTER, create_string_buffer
GL = ctypes.cdll.LoadLibrary('/System/Library/Frameworks/OpenGL.framework/OpenGL')
attrs = (c_int * 8)(99, 0x3200, 73, 0, 0, 0, 0, 0)       # core profile 3.2+, accelerated
pix = c_void_p(); npix = c_int()
if GL.CGLChoosePixelFormat(attrs, byref(pix), byref(npix)) != 0 or not pix:
    attrs = (c_int * 4)(99, 0x3200, 0, 0)                  # any renderer
    err = GL.CGLChoosePixelFormat(attrs, byref(pix), byref(npix))
    if err != 0 or not pix: sys.exit('no OpenGL pixel format available (CGL error %d)' % err)
ctx = c_void_p()
err = GL.CGLCreateContext(pix, None, byref(ctx))
if err != 0 or not ctx: sys.exit('CGLCreateContext failed (%d)' % err)
GL.CGLSetCurrentContext(ctx)
GL.glGetString.restype = c_char_p
print('GL:', GL.glGetString(0x1F01).decode(), '|', GL.glGetString(0x1F02).decode(), '| GLSL', GL.glGetString(0x8B8C).decode())
GL.glCreateShader.restype = c_uint; GL.glCreateProgram.restype = c_uint
def compile_(kind, src, name):
    sh = GL.glCreateShader(kind)
    s = src.replace('#version 300 es', '#version 330 core', 1)
    buf = c_char_p(s.encode()); ln = c_int(len(s.encode()))
    GL.glShaderSource(sh, 1, byref(buf), byref(ln)); GL.glCompileShader(sh)
    ok = c_int(); GL.glGetShaderiv(sh, 0x8B81, byref(ok))
    log = create_string_buffer(8192); GL.glGetShaderInfoLog(sh, 8192, None, log)
    if not ok.value:
        lines = s.split('\n'); print('  COMPILE FAIL', name); print('  ' + log.value.decode().strip().replace('\n', '\n  '))
        import re
        for m in re.finditer(r'0:(\d+)', log.value.decode()):
            i = int(m.group(1)) - 1
            if 0 <= i < len(lines): print('    line %d: %s' % (i + 1, lines[i].strip()[:140])); break
    return sh, bool(ok.value)
progs = json.load(open('/tmp/sr-shaders.json')); bad = 0
for name, p in progs.items():
    vs, okv = compile_(0x8B31, p['vs'], name + '.vs'); fs, okf = compile_(0x8B30, p['fs'], name + '.fs')
    if not (okv and okf): bad += 1; print('%-9s FAIL (compile)' % name); continue
    prog = GL.glCreateProgram(); GL.glAttachShader(prog, vs); GL.glAttachShader(prog, fs); GL.glLinkProgram(prog)
    ok = c_int(); GL.glGetProgramiv(prog, 0x8B82, byref(ok)); log = create_string_buffer(8192); GL.glGetProgramInfoLog(prog, 8192, None, log)
    if ok.value: print('%-9s OK (compiled + linked)' % name)
    else: bad += 1; print('%-9s FAIL (link)\n  %s' % (name, log.value.decode().strip()))
sys.exit(1 if bad else 0)
