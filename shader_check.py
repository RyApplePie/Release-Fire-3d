import ctypes as C, os, re
from pathlib import Path
os.environ['EGL_PLATFORM']='surfaceless'
E=C.CDLL('libEGL.so.1'); G=C.CDLL('libGLESv2.so.2')
P=C.c_void_p; I=C.c_int; U=C.c_uint; S=C.c_char_p
def f(lib,n,result,*args):
 fn=getattr(lib,n);fn.restype=result;fn.argtypes=args;return fn
get=f(E,'eglGetDisplay',P,P); init=f(E,'eglInitialize',U,P,C.POINTER(I),C.POINTER(I)); choose=f(E,'eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)); bind=f(E,'eglBindAPI',U,U); ctx=f(E,'eglCreateContext',P,P,P,P,C.POINTER(I)); surf=f(E,'eglCreatePbufferSurface',P,P,P,C.POINTER(I)); current=f(E,'eglMakeCurrent',U,P,P,P,P)
d=get(None);ma=I();mi=I()
assert init(d,C.byref(ma),C.byref(mi)),'EGL init'
assert bind(0x30A0)
atts=(I*9)(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3038)
cfg=P();num=I();assert choose(d,atts,C.byref(cfg),1,C.byref(num)) and num.value
c=ctx(d,cfg,None,(I*3)(0x3098,2,0x3038));assert c
p=surf(d,cfg,(I*5)(0x3057,64,0x3056,64,0x3038));assert p and current(d,p,p,c)
create=f(G,'glCreateShader',U,U);source=f(G,'glShaderSource',None,U,I,C.POINTER(S),C.POINTER(I));compile=f(G,'glCompileShader',None,U);getiv=f(G,'glGetShaderiv',None,U,U,C.POINTER(I));log=f(G,'glGetShaderInfoLog',None,U,I,C.POINTER(I),P)
pr=f(G,'glCreateProgram',U)();attach=f(G,'glAttachShader',None,U,U);link=f(G,'glLinkProgram',None,U);getp=f(G,'glGetProgramiv',None,U,U,C.POINTER(I));getpl=f(G,'glGetProgramInfoLog',None,U,I,C.POINTER(I),P)
text=Path('Release_Fire_3D_v0.57.1.html').read_text()
for typ,kind in [('VERTEX_SHADER',0x8B31),('FRAGMENT_SHADER',0x8B30)]:
 sh=create(kind);src=re.search(r'shader\(gl\.'+typ+r',`(.*?)`\)\)',text,re.S).group(1).encode();ss=S(src);source(sh,1,C.byref(ss),None);compile(sh);ok=I();getiv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(4096);log(sh,4096,None,buf);print(typ,ok.value,buf.value.decode());assert ok.value;attach(pr,sh)
link(pr);ok=I();getp(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(4096);getpl(pr,4096,None,buf);print('PROGRAM LINK',ok.value,buf.value.decode());assert ok.value

# Verify independent arsenal shader using the same real GLES 2 context.
pr=f(G,'glCreateProgram',U)()
for name,kind in [('previewVertex',0x8B31),('previewFragment',0x8B30)]:
 sh=create(kind);src=re.search(r'const '+name+r'=`(.*?)`;',text,re.S).group(1).encode();ss=S(src);source(sh,1,C.byref(ss),None);compile(sh);ok=I();getiv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(4096);log(sh,4096,None,buf);print(name,ok.value,buf.value.decode());assert ok.value;attach(pr,sh)
link(pr);ok=I();getp(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(4096);getpl(pr,4096,None,buf);print('PREVIEW PROGRAM LINK',ok.value,buf.value.decode());assert ok.value
