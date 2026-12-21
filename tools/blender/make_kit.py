# 한판 오락실 3D 소품 묶음 만들기 (Blender 5.x)
#   "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/blender/make_kit.py -- [미리보기.png]
# 결과: public/models/kit.glb  (사람 캐릭터 부위·머리 모양·모자, 화분, 벤치, 물탱크, 옥탑, 실외기, 파라솔, 건물, 볼링핀, 라켓 …)
# 색은 전부 재질 색(텍스처 없음)이라 파일이 작다. 캐릭터 몸 색은 게임에서 재질 "body"/"dark" 를 갈아 끼운다.
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, Euler

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "models", "kit.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[0] if argv else None
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)

def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def rgb(hexs):
    h = hexs.lstrip("#")
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))

MATS = {}
def M(name, color=None, rough=0.7, emit=None, strength=1.0, metal=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb(color), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*rgb(emit), 1)
        b.inputs["Emission Strength"].default_value = strength
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.blend_method = "BLEND" if hasattr(m, "blend_method") else m.blend_method
    MATS[name] = m
    return m

class Asset:
    """부품을 하나의 메쉬로 모아 담는다 (재질은 면마다)."""
    def __init__(self, name):
        self.name, self.bm, self.slots = name, bmesh.new(), []
    def slot(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)
    def add(self, tb, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, recalc=True):
        mx = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
        tb.transform(mx)
        i = self.slot(mat)
        for f in tb.faces:
            f.material_index = i
            f.smooth = smooth
        if recalc:
            bmesh.ops.recalc_face_normals(tb, faces=tb.faces)
        tmp = bpy.data.meshes.new("tmp")
        tb.to_mesh(tmp); tb.free()
        self.bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    # ── 기본 모양 ──
    def sphere(self, mat, r=1, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), seg=24, rings=14, fn=None):
        tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=seg, v_segments=rings, radius=r)
        if fn:
            for v in tb.verts: v.co = fn(v.co.copy())
        self.add(tb, mat, loc, rot, scale)
    def ico(self, mat, r=1, loc=(0, 0, 0), scale=(1, 1, 1), sub=2, jitter=0.0, smooth=False):
        tb = bmesh.new(); bmesh.ops.create_icosphere(tb, subdivisions=sub, radius=r)
        if jitter:
            for v in tb.verts: v.co *= 1 + (random.random() - 0.5) * jitter
        self.add(tb, mat, loc, (random.random() * 6, random.random() * 6, 0), scale, smooth)
    def cyl(self, mat, r1=1, r2=None, h=1, loc=(0, 0, 0), rot=(0, 0, 0), seg=20, caps=True, scale=(1, 1, 1)):
        tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r1 if r2 is None else r2, depth=h)
        self.add(tb, mat, loc, rot, scale)
    def box(self, mat, size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.03, seg=2):
        tb = bmesh.new(); bmesh.ops.create_cube(tb, size=1)
        for v in tb.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        b = min(bevel, min(size) * 0.45)
        if b > 0:
            bmesh.ops.bevel(tb, geom=list(tb.edges), offset=b, segments=seg, affect="EDGES", profile=0.5)
        self.add(tb, mat, loc, rot, smooth=b > 0)
    def torus(self, mat, R=1, r=0.1, loc=(0, 0, 0), rot=(0, 0, 0), seg=28, tube=8, arc=math.tau, scale=(1, 1, 1), start=0.0):
        tb = bmesh.new()
        n = seg if arc >= math.tau - 1e-6 else seg + 1
        rings = []
        for i in range(n):
            a = start + arc * i / seg
            c = Vector((math.cos(a) * R, math.sin(a) * R, 0)); d = Vector((math.cos(a), math.sin(a), 0))
            rings.append([tb.verts.new(c + d * math.cos(t * math.tau / tube) * r + Vector((0, 0, math.sin(t * math.tau / tube) * r))) for t in range(tube)])
        cnt = seg if arc >= math.tau - 1e-6 else seg
        for i in range(cnt):
            a, b = rings[i], rings[(i + 1) % n]
            for t in range(tube):
                tb.faces.new((a[t], b[t], b[(t + 1) % tube], a[(t + 1) % tube]))
        if arc < math.tau - 1e-6:
            tb.faces.new(rings[0]); tb.faces.new(list(reversed(rings[-1])))
        self.add(tb, mat, loc, rot, scale)
    def lathe(self, mat, profile, loc=(0, 0, 0), seg=24, bands=None, scale=(1, 1, 1)):
        """profile: [(반지름, 높이), …] 아래에서 위로. bands: [(z0, z1, 재질)] 이 높이의 면은 다른 재질."""
        tb = bmesh.new(); rings = []
        for (r, z) in profile:
            rings.append([tb.verts.new((math.cos(k * math.tau / seg) * r, math.sin(k * math.tau / seg) * r, z)) for k in range(seg)])
        faces = []
        for i in range(len(rings) - 1):
            for k in range(seg):
                faces.append((tb.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k])), (profile[i][1] + profile[i + 1][1]) / 2))
        if profile[0][0] > 1e-5: tb.faces.new(list(reversed(rings[0])))
        if profile[-1][0] > 1e-5: tb.faces.new(rings[-1])
        bmesh.ops.remove_doubles(tb, verts=tb.verts, dist=1e-5)
        tag = {}
        if bands:
            for f, z in faces:
                for (z0, z1, bm_) in bands:
                    if z0 <= z <= z1 and f.is_valid: tag[f.index] = bm_
        tb.faces.index_update()
        mx = Matrix.Translation(Vector(loc)) @ Matrix.Diagonal((*scale, 1))
        tb.transform(mx)
        base = self.slot(mat)
        if bands:
            zs = {id(f): z for f, z in faces if f.is_valid}
        for f in tb.faces:
            f.smooth = True; f.material_index = base
        if bands:
            for f, z in faces:
                if not f.is_valid: continue
                for (z0, z1, bm_) in bands:
                    if z0 <= z <= z1: f.material_index = self.slot(bm_)
        bmesh.ops.recalc_face_normals(tb, faces=tb.faces)
        tmp = bpy.data.meshes.new("tmp"); tb.to_mesh(tmp); tb.free(); self.bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    def done(self, split=38, pivot=None):
        """pivot: 이 점이 물체의 원점(게임에서 돌리는 관절 자리)이 된다."""
        if pivot:
            bmesh.ops.translate(self.bm, vec=-Vector(pivot), verts=self.bm.verts)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.slots: me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        if pivot:
            ob.location = Vector(pivot)
        bpy.context.scene.collection.objects.link(ob)
        es = ob.modifiers.new("split", "EDGE_SPLIT"); es.split_angle = math.radians(split)
        return ob

# ── 공통 재질 ──
BODY = M("body", "#ff9db5", 0.5)
DARK = M("dark", "#d6688a", 0.6)
INK = M("ink", "#2b2d4e", 0.25)
WHITE = M("white", "#ffffff", 0.3, emit="#ffffff", strength=0.6)
BLUSH = M("blush", "#ff8fa8", 0.8, emit="#ff8fa8", strength=0.25)
POT = M("pot", "#c9653e", 0.75); POT2 = M("pot2", "#a94f2e", 0.8); SOIL = M("soil", "#5a3a2a", 1)
G1 = M("leaf1", "#5fae5a", 0.8); G2 = M("leaf2", "#3f8f5a", 0.8); G3 = M("leaf3", "#86c56a", 0.8)
WOOD = M("wood", "#b07a4e", 0.7); WOOD2 = M("wood2", "#8f5f3a", 0.75)
STEEL = M("steel", "#39406e", 0.45, metal=0.3); METAL = M("metal", "#c9ced8", 0.4, metal=0.5)
CREAM = M("cream", "#f3d6ae", 0.85); CREAM2 = M("cream2", "#e3bf93", 0.85)
TEAL = M("teal", "#3f8f86", 0.6); CORAL = M("coral", "#ff5d73", 0.55); YELL = M("yellow", "#ffc93c", 0.55)
GLASS = M("glass", "#bfe6ff", 0.15, emit="#ffe9a8", strength=1.2)
LAMP = M("lamp", "#fff2b8", 0.4, emit="#ffe9a8", strength=4)
ROOFB = M("roofblue", "#7b8fc0", 0.6); TANKC = M("tank", "#e9d6b4", 0.6)
ACW = M("acwhite", "#e7e3da", 0.5); ACD = M("acdark", "#6f7690", 0.5)

# ── 사람 캐릭터 (머리 큰 꼬마, 약 2등신). 발밑이 원점, 얼굴은 -Y = 게임의 +Z. 키 약 1.28 (게임에서 r 0.66 일 때) ──
# 부위마다 따로 내보내고, 물체 원점 = 관절 자리라서 게임이 팔다리를 돌려 움직인다.
#   p_head(목) · p_torso(원점) · p_armL/p_armR(어깨) · p_legL/p_legR(엉덩이)
#   hair_*(머리 모양, 목 기준) · p_cap · hat_*(모자) · acc_*(얼굴 장식)  — 전부 목 기준이라 머리에 그대로 붙인다
# 재질: body = 윗옷(고른 색), dark = 바지, skin = 피부, hair = 머리카락, hairshine = 머리 윤기 → 게임이 사람마다 색을 바꾼다
# 귀엽게 보이는 규칙(2026-12-21): 머리가 키의 60% 남짓, 눈은 크고 얼굴 아래쪽에 넓게, 볼 터치 크게,
#   팔다리는 짧고 손은 벙어리장갑처럼 동그랗게, 신발은 통통하게. 머리카락은 매끈한 덩어리(구슬 앞머리 없음),
#   끝자락은 머리 쪽으로 말려 들어가 헬멧처럼 떠 보이지 않게.
SKIN = M("skin", "#f6cfae", 0.75)
HAIR = M("hair", "#4a3226", 0.45)
SHINE = M("hairshine", "#8a6a58", 0.3)
SHOE = M("shoe", "#4a4f9e", 0.45)
SOLE = M("sole", "#fffdf6", 0.6)
EYE = M("eye", "#231c3a", 0.12)
IRIS = M("iris", "#5a4a9c", 0.2)
GOLD = M("gold", "#ffcf3f", 0.3, metal=0.5)
CHEF = M("chef", "#fffdf6", 0.75)
PINK = M("pink", "#ffb3c4", 0.7)
GLASSD = M("shade", "#2b2d4e", 0.15, metal=0.3)
TAPE = M("tape", "#f3d9b8", 0.8)
NECK = (0, 0, 0.48)
HC = Vector((0, 0, 0.84)); HR = 0.4; HS = (1.1, 1.0, 0.94)      # 머리(얼굴) 타원체
HRX, HRY, HRZ = HR * HS[0], HR * HS[1], HR * HS[2]
HAIR_C = Vector((0, 0.02, 0.855)); HAIR_R = 0.43; HAIR_S = (1.1, 1.06, 0.98)

def addm(a, tb, mat, mx, smooth=True):
    tb.transform(mx)
    i = a.slot(mat)
    for f in tb.faces:
        f.material_index = i; f.smooth = smooth
    bmesh.ops.recalc_face_normals(tb, faces=tb.faces)
    tmp = bpy.data.meshes.new("tmp"); tb.to_mesh(tmp); tb.free(); a.bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)

def face_pt(x, z, push=0.0):
    """얼굴(머리 타원체) 앞면 위의 점과 바깥 방향."""
    u, w = x / HRX, (z - HC.z) / HRZ
    y = -HRY * math.sqrt(max(0.0, 1 - u * u - w * w))
    n = Vector((x / HRX ** 2, y / HRY ** 2, (z - HC.z) / HRZ ** 2)).normalized()
    return Vector((x, y + HC.y, z)) + n * push, n

def on_face(x, z, push=0.0):
    p, n = face_pt(x, z, push)
    return Matrix.Translation(p) @ n.to_track_quat("-Y", "Z").to_matrix().to_4x4()

def decal(a, mat, x, z, size, push=0.0, seg=14, rings=8, roll=0.0):
    """얼굴에 붙이는 납작한 타원(눈·볼). size=(가로, 두께, 세로)."""
    tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=seg, v_segments=rings, radius=1)
    for v in tb.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if roll: tb.transform(Matrix.Rotation(roll, 4, "Y"))
    addm(a, tb, mat, on_face(x, z, push))

def torus_bm(R, r, seg, tube, arc, start):
    tb = bmesh.new(); n = seg + 1; rings = []
    for i in range(n):
        an = start + arc * i / seg
        c = Vector((math.cos(an) * R, math.sin(an) * R, 0)); d = Vector((math.cos(an), math.sin(an), 0))
        rings.append([tb.verts.new(c + d * math.cos(t * math.tau / tube) * r + Vector((0, 0, math.sin(t * math.tau / tube) * r))) for t in range(tube)])
    for i in range(seg):
        A, B = rings[i], rings[i + 1]
        for t in range(tube):
            tb.faces.new((A[t], B[t], B[(t + 1) % tube], A[(t + 1) % tube]))
    if arc < math.tau - 1e-6:
        tb.faces.new(rings[0]); tb.faces.new(list(reversed(rings[-1])))
    else:
        bmesh.ops.remove_doubles(tb, verts=tb.verts, dist=1e-5)
    return tb

def sph_pt(ph, el, k=1.0, R=HAIR_R, c=HAIR_C, s=HAIR_S):
    """머리카락 껍질 위의 점: ph 0 = 정면(-Y), +면 왼쪽(+X). el 위로 올린 각."""
    return Vector((c.x + math.sin(ph) * math.cos(el) * R * k * s[0], c.y - math.cos(ph) * math.cos(el) * R * k * s[1], c.z + math.sin(el) * R * k * s[2]))

def person_head():
    a = Asset("p_head")
    a.sphere(SKIN, HR, HC, HS, seg=24, rings=14)
    for e in (-1, 1):
        a.sphere(SKIN, 0.075, (e * 0.435, 0.03, 0.8), (0.5, 0.75, 0.95), seg=8, rings=5)      # 귀
        ex, ez = e * 0.165, 0.79
        decal(a, EYE, ex, ez, (0.074, 0.03, 0.1), -0.004, 12, 8)                 # 큰 눈
        decal(a, IRIS, ex, ez - 0.035, (0.05, 0.03, 0.045), 0.006, 10, 5)        # 눈 아래쪽 보랏빛
        decal(a, WHITE, ex - 0.026, ez + 0.036, (0.032, 0.02, 0.036), 0.016, 8, 5)   # 반짝 큰 점
        decal(a, WHITE, ex + 0.024, ez - 0.042, (0.016, 0.014, 0.016), 0.016, 6, 4)  # 반짝 작은 점
        decal(a, BLUSH, e * 0.275, 0.695, (0.08, 0.02, 0.048), 0.0, 10, 5)       # 볼 터치
    tb = torus_bm(0.042, 0.013, 10, 5, math.radians(140), math.radians(200))      # 작게 웃는 입
    tb.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    addm(a, tb, INK, on_face(0, 0.705, 0.004))
    return a.done(60, NECK)

def shell(a, mat, front, side, back, flare=0.0, seg=36, rings=16, R=HAIR_R, tuck=0.1, band=0.35, top=None, s=HAIR_S, c=HAIR_C):
    """머리 위를 덮는 머리카락 껍질. front/side/back: 남길 높이(-1 아래 ~ 1 꼭대기), front 는 함수(ph)여도 된다.
    flare: 아래쪽을 바깥으로 벌림. tuck: 끝자락을 머리 쪽으로 말아 넣는 정도. top: 이 높이 위는 지운다(모자 밑 머리)."""
    tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=seg, v_segments=rings, radius=R)
    bmesh.ops.delete(tb, geom=[v for v in tb.verts if v.co.z < -R * 0.999], context="VERTS")
    if top is not None:
        bmesh.ops.delete(tb, geom=[v for v in tb.verts if v.co.z > R * top + 1e-6], context="VERTS")
    def thr_of(x, y, h):
        f = -y / h; ph = math.atan2(x, -y)
        fv = front(ph) if callable(front) else front
        bv = back(ph) if callable(back) else back
        return side + (fv - side) * (f ** 0.8) if f > 0 else side + (bv - side) * (-f)
    for v in tb.verts:
        x, y, z = v.co.x / R, v.co.y / R, v.co.z / R
        h = math.hypot(x, y)
        if h < 1e-6: continue
        thr = thr_of(x, y, h)
        if z < thr:
            q = math.sqrt(max(0.0, 1 - thr * thr))
            v.co = Vector((x / h * q * R, y / h * q * R, thr * R))
    bmesh.ops.remove_doubles(tb, verts=tb.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(tb, edges=tb.edges, dist=1e-4)
    for v in tb.verts:
        x, y, z = v.co.x / R, v.co.y / R, v.co.z / R
        h = math.hypot(x, y)
        if h < 1e-6: continue
        d = z - thr_of(x, y, h)
        if flare and z < 0:
            k = 1 + flare * (-z)
            v.co.x *= k; v.co.y *= k if v.co.y > 0 else 1 + (k - 1) * 0.4
        if tuck and d < band:
            v.co *= 1 - tuck * (1 - max(0.0, d) / band) ** 2
    a.add(tb, mat, c, (0, 0, 0), s, recalc=False)

def shine(a, el=0.62, arc=75, start=-128, k=1.012):
    """머리 윤기 띠(정수리 앞쪽 비스듬한 호)."""
    R = HAIR_R * math.cos(el) * k
    tb = torus_bm(R, 0.03, 12, 5, math.radians(arc), math.radians(start))
    for v in tb.verts: v.co.z *= 0.5
    tb.transform(Matrix.Diagonal((HAIR_S[0], HAIR_S[1], 1, 1)))
    tb.transform(Matrix.Rotation(-0.18, 4, "Y"))
    addm(a, tb, SHINE, Matrix.Translation(HAIR_C + Vector((0, 0, math.sin(el) * HAIR_R * HAIR_S[2] * k))))

def locks(ph, k, amp, off=0.0):
    """머리 다발 끝: 다발 가운데는 둥글게 내려오고 사이는 뾰족하게 갈라진다(0 = 다발 끝, amp = 갈라진 곳)."""
    return amp * (1 - abs(math.sin(ph * k + off)))
def side_part(ph):      # 옆으로 넘긴 앞머리: 한쪽(+X)이 살짝 올라가고, 동글동글한 다발 셋
    return 0.13 + 0.12 * max(0.0, min(1.0, (ph + 0.2) / 1.0)) + locks(ph, 3.6, 0.13, 0.5)
def mid_part(ph):       # 가운데 가르마: 가운데가 올라가고 양옆으로 다발
    return 0.13 + 0.16 * math.exp(-(ph / 0.22) ** 2) + locks(abs(ph), 4.0, 0.11, 1.2)
def blunt(ph):          # 일자 앞머리(끝만 살짝 물결)
    return 0.15 + locks(ph, 6.0, 0.035, 1.57)
def zigzag(ph):         # 삐죽 앞머리
    t = (ph * 4.2 + 0.5) % 2.0
    return 0.15 + 0.13 * abs(t - 1.0)
def nape(base, amp=0.16, k=3.5):      # 뒷머리 끝 다발(뒤에서 봐도 머리카락으로 보이게)
    return lambda ph: base + locks(ph - math.pi, k, amp, 1.57)

def tuft(a, ph, el, length=0.16, r=0.06, bend=0.5, tip=0.18, mat=None, sweep=None):
    """끝이 둥근 머리 한 가닥(삐침·삐죽머리)."""
    p = sph_pt(ph, el, 0.93); d = (p - HAIR_C).normalized()
    if sweep: d = (d + Vector(sweep)).normalized()
    tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=True, segments=8, radius1=r, radius2=r * tip, depth=length)
    for v in tb.verts:
        t = (v.co.z + length / 2) / length
        v.co.z += length / 2; v.co.y += bend * 0.18 * t * t * length / 0.16
    addm(a, tb, mat or HAIR, Matrix.Translation(p) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4())

def hair_short():
    a = Asset("hair_short"); shell(a, HAIR, side_part, -0.12, nape(-0.6)); shine(a)
    tuft(a, 0.35, 1.2, 0.12, 0.06, 0.0, 0.4, sweep=(0.15, 1.1, 0.5))      # 정수리 삐침 한 가닥
    return a.done(70, NECK)

def hair_spiky():
    a = Asset("hair_spiky"); shell(a, HAIR, zigzag, -0.05, nape(-0.5, 0.12, 4.0), seg=32, rings=16); shine(a, 0.75, 60)
    for ph, el, ln in [(-0.5, 0.7, 0.2), (0.35, 0.72, 0.21), (-1.5, 0.6, 0.2), (1.5, 0.6, 0.2), (-2.5, 0.55, 0.2), (2.5, 0.55, 0.2),
                       (3.14, 0.6, 0.21), (0, 1.25, 0.22), (-2.0, 1.05, 0.22), (2.0, 1.05, 0.22), (3.14, 1.05, 0.22)]:
        tuft(a, ph, el, ln * 0.85, 0.13, 0.0, 0.32, sweep=(0, 0.75, 0.15))      # 굵고 끝이 둥근 삐죽 다발
    return a.done(40, NECK)

def hair_bob():
    a = Asset("hair_bob"); shell(a, HAIR, blunt, -0.72, nape(-0.84, 0.06, 5.0), flare=0.16, tuck=0.12, band=0.4); shine(a)
    return a.done(70, NECK)

def hair_twin():      # 양갈래: 귀 옆으로 동그란 다발 (위·뒤에서도 보이게 크게)
    a = Asset("hair_twin"); shell(a, HAIR, mid_part, -0.15, nape(-0.58)); shine(a)
    for e in (-1, 1):
        a.sphere(HAIR, 1, (e * 0.55, 0.1, 0.8), (0.14, 0.14, 0.19), rot=(0, e * 0.35, 0), seg=14, rings=9)
        a.sphere(CORAL, 1, (e * 0.47, 0.07, 0.92), (0.05, 0.06, 0.05), seg=8, rings=6)
    return a.done(70, NECK)

def hair_pony():      # 꽁지머리: 뒤통수 높이 묶어 아래로 늘어진 다발
    a = Asset("hair_pony"); shell(a, HAIR, side_part, -0.12, nape(-0.55, 0.08)); shine(a)
    a.sphere(CORAL, 1, (0, 0.45, 1.12), (0.07, 0.055, 0.07), seg=10, rings=6)      # 머리끈
    tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=14, v_segments=10, radius=1)
    for v in tb.verts:      # 위가 가늘고 아래가 둥근 물방울
        t = (1 - v.co.z) / 2
        w = 0.08 + 0.1 * math.sin(min(1.0, t * 1.2) * math.pi * 0.8)
        v.co = Vector((v.co.x * w, v.co.y * w, v.co.z * 0.27))
    addm(a, tb, HAIR, Matrix.Translation((0, 0.6, 0.9)) @ Matrix.Rotation(0.5, 4, "X"))
    return a.done(70, NECK)

def hair_curly():     # 뽀글 머리: 큰 몽글몽글 덩어리 (작은 구슬이 아니라 구름처럼)
    a = Asset("hair_curly"); shell(a, HAIR, 0.36, -0.3, -0.65, flare=0.08, seg=20, rings=12)
    pts = []
    for el, n, sk, rr in ((1.3, 3, 0.4, 0.17), (0.85, 7, 0.0, 0.17), (0.4, 9, 0.35, 0.16), (-0.05, 8, 0.0, 0.15), (-0.45, 7, 0.4, 0.13)):
        for i in range(n):
            ph = (i / n) * math.tau + sk
            pw = abs(math.atan2(math.sin(ph), math.cos(ph)))
            if el < 1.0 and pw < (1.15 if el < 0.2 else 0.62 if el < 0.6 else 0.3): continue      # 얼굴 앞은 비운다
            pts.append((sph_pt(ph, el, 1.0), rr))
    for p, rr in pts:
        a.sphere(HAIR, rr, p, seg=9, rings=6)
    return a.done(70, NECK)

def hair_topbun():    # 똥머리: 정수리에 동그랗게 하나
    a = Asset("hair_topbun"); shell(a, HAIR, mid_part, -0.2, nape(-0.6)); shine(a, 0.5)
    a.sphere(HAIR, 0.16, (0, 0.06, 1.36), (1, 1, 0.88), seg=14, rings=9)
    a.torus(CORAL, 0.1, 0.026, (0, 0.06, 1.26), seg=16, tube=6)
    return a.done(70, NECK)

def hair_under():     # 모자 밑에 보이는 머리(옆·뒤·앞머리 조금). 윗부분은 모자에 가려서 지운다
    a = Asset("hair_under"); shell(a, HAIR, lambda ph: 0.13 + locks(ph, 4.5, 0.07, 1.57), -0.12, nape(-0.6), top=0.4)
    return a.done(70, NECK)

CAP_R = HAIR_R * 1.05
def hat_rim_z(thr, R=CAP_R):
    return HAIR_C.z + thr * R * HAIR_S[2]

def p_cap():
    a = Asset("p_cap")
    shell(a, DARK, 0.42, 0.24, 0.14, R=CAP_R, tuck=0.0, seg=28, rings=16)
    zf = hat_rim_z(0.42); yf = HAIR_C.y - math.sqrt(1 - 0.42 ** 2) * CAP_R * HAIR_S[1]
    a.cyl(DARK, 0.27, 0.27, 0.035, (0, yf - 0.1, zf - 0.01), rot=(-0.12, 0, 0), seg=18, scale=(1, 0.66, 1))      # 챙
    a.sphere(BODY, 0.05, sph_pt(0, math.pi / 2, 1.06, CAP_R), (1, 1, 0.6), seg=8, rings=5)
    a.sphere(BODY, 1, sph_pt(0, 0.72, 1.0, CAP_R), (0.1, 0.045, 0.08), rot=(-0.75, 0, 0), seg=12, rings=6)      # 앞 배지
    return a.done(50, NECK)

def hat_beanie():     # 털모자: 옷 색(body) + 흰 띠 + 방울
    a = Asset("hat_beanie"); R = HAIR_R * 1.035; t0 = 0.12; SZ = 1.36
    shell(a, BODY, t0, t0, t0, R=R, tuck=0.0, seg=28, rings=16, s=(HAIR_S[0], HAIR_S[1], SZ))
    q = math.sqrt(1 - t0 * t0) * R
    a.torus(CHEF, q * 0.985, 0.045, (0, HAIR_C.y, HAIR_C.z + t0 * R * SZ + 0.02), seg=28, tube=8, scale=(HAIR_S[0], HAIR_S[1], 1.3))
    a.sphere(CHEF, 0.105, (0, HAIR_C.y + 0.03, HAIR_C.z + R * SZ + 0.07), seg=12, rings=8)
    return a.done(50, NECK)

def hat_ribbon():
    a = Asset("hat_ribbon"); c = sph_pt(0.85, 0.85, 1.03)
    for e in (-1, 1):
        a.sphere(CORAL, 0.11, c + Vector((e * 0.1, 0, e * 0.015)), (1, 0.45, 0.72), rot=(0, e * 0.35, 0.6), seg=12, rings=7)
    a.sphere(CORAL, 0.05, c, seg=8, rings=6)
    return a.done(50, NECK)

def hat_crown():
    a = Asset("hat_crown"); z = HAIR_C.z + HAIR_R * HAIR_S[2] + 0.02
    a.cyl(GOLD, 0.17, 0.19, 0.09, (0, 0.03, z), seg=14, caps=False)
    for k in range(6):
        ang = k * math.tau / 6
        a.cyl(GOLD, 0.045, 0.0, 0.1, (math.sin(ang) * 0.175, 0.03 - math.cos(ang) * 0.175, z + 0.09), seg=5)
        a.sphere(GOLD, 0.024, (math.sin(ang) * 0.175, 0.03 - math.cos(ang) * 0.175, z + 0.145), seg=6, rings=4)
    a.sphere(CORAL, 0.032, (0, -0.15, z), (1, 0.6, 1), seg=8, rings=5)
    return a.done(40, NECK)

def hat_flower():
    a = Asset("hat_flower"); c = sph_pt(0.7, 0.5, 1.03)
    n = (c - HAIR_C).normalized(); mx = Matrix.Translation(c) @ n.to_track_quat("-Y", "Z").to_matrix().to_4x4()
    for k in range(5):
        ang = k * math.tau / 5
        tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=8, v_segments=5, radius=1)
        for v in tb.verts: v.co = Vector((v.co.x * 0.055 + math.cos(ang) * 0.06, v.co.y * 0.025, v.co.z * 0.055 + math.sin(ang) * 0.06))
        addm(a, tb, PINK, mx)
    tb = bmesh.new(); bmesh.ops.create_uvsphere(tb, u_segments=8, v_segments=5, radius=0.04)
    tb.transform(Matrix.Translation((0, -0.02, 0))); addm(a, tb, YELL, mx)
    return a.done(50, NECK)

def hat_cat():
    a = Asset("hat_cat")
    for e in (-1, 1):
        p = sph_pt(e * 0.62, 0.95, 0.96); d = ((p - HAIR_C).normalized() + Vector((0, 0, 0.6))).normalized()
        rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=True, segments=10, radius1=0.12, radius2=0.015, depth=0.2)
        for v in tb.verts: v.co.y *= 0.55; v.co.z += 0.1
        addm(a, tb, HAIR, Matrix.Translation(p) @ rot)
        tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=True, segments=8, radius1=0.07, radius2=0.01, depth=0.13)
        for v in tb.verts: v.co.y *= 0.4; v.co.z += 0.075
        addm(a, tb, PINK, Matrix.Translation(p) @ rot @ Matrix.Translation((0, -0.04, 0)))
    return a.done(50, NECK)

def hat_phones():
    a = Asset("hat_phones"); R = HAIR_R * HAIR_S[0] + 0.03
    a.torus(CORAL, R, 0.03, (0, 0.03, HAIR_C.z), rot=(math.pi / 2, 0, 0), seg=18, tube=6, arc=math.pi, start=0, scale=(1, 1, 1))
    for e in (-1, 1):
        a.cyl(INK, 0.11, 0.11, 0.09, (e * (R - 0.01), 0.03, 0.82), rot=(0, math.pi / 2, 0), seg=16)
        a.cyl(CORAL, 0.08, 0.08, 0.02, (e * (R + 0.04), 0.03, 0.82), rot=(0, math.pi / 2, 0), seg=14)
    return a.done(40, NECK)

def hat_horn():
    a = Asset("hat_horn")
    for e in (-1, 1):
        p = sph_pt(e * 0.45, 1.05, 0.98)
        a.cyl(YELL, 0.065, 0.0, 0.2, p + Vector((0, 0, 0.08)), rot=(0, e * 0.35, 0), seg=10)
    return a.done(40, NECK)

def acc_glasses():
    a = Asset("acc_glasses")
    for e in (-1, 1):
        tb = torus_bm(0.11, 0.014, 18, 5, math.tau, 0); tb.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
        addm(a, tb, INK, on_face(e * 0.165, 0.79, 0.04))
    p0, _ = face_pt(0, 0.8, 0.05)
    a.box(INK, (0.07, 0.015, 0.015), p0, bevel=0)
    return a.done(40, NECK)

def acc_sun():
    a = Asset("acc_sun")
    for e in (-1, 1):
        decal(a, GLASSD, e * 0.165, 0.8, (0.11, 0.03, 0.085), 0.03, 14, 7)
    p0, _ = face_pt(0, 0.82, 0.04)
    a.box(INK, (0.12, 0.02, 0.022), p0, bevel=0)
    return a.done(40, NECK)

def acc_band():
    a = Asset("acc_band")
    for r in (-0.55, 0.55):
        tb = bmesh.new(); bmesh.ops.create_cube(tb, size=1)
        for v in tb.verts: v.co = Vector((v.co.x * 0.13, v.co.y * 0.02, v.co.z * 0.045))
        tb.transform(Matrix.Rotation(r, 4, "Y"))
        addm(a, tb, TAPE, on_face(-0.25, 0.72, 0.012), smooth=False)
    return a.done(40, NECK)

def person_torso():
    a = Asset("p_torso")
    a.lathe(BODY, [(0.0, 0.13), (0.14, 0.135), (0.19, 0.16), (0.215, 0.22), (0.212, 0.3), (0.195, 0.37), (0.165, 0.43), (0.11, 0.472), (0.0, 0.49)], seg=18,
            bands=[(0.0, 0.235, DARK)], scale=(1, 0.86, 1))
    return a.done(50)

SHOULDER = 0.42
def person_arm(e, name):
    a = Asset(name); x = e * 0.19
    a.sphere(BODY, 0.078, (x, 0, SHOULDER - 0.01), seg=10, rings=6)      # 소매
    a.cyl(SKIN, 0.052, 0.05, 0.09, (x, 0, SHOULDER - 0.085), seg=10)
    a.sphere(SKIN, 0.07, (x, -0.005, SHOULDER - 0.15), (1, 0.92, 1.0), seg=10, rings=7)      # 동그란 손
    return a.done(50, (x, 0, SHOULDER))

HIP = 0.2
def person_leg(e, name):
    a = Asset(name); x = e * 0.095
    a.cyl(DARK, 0.085, 0.075, 0.12, (x, 0, HIP - 0.05), seg=10)
    a.sphere(SHOE, 0.1, (x, -0.035, 0.075), (0.92, 1.3, 0.72), seg=12, rings=8)      # 통통한 신발
    a.cyl(SOLE, 0.093, 0.093, 0.035, (x, -0.035, 0.03), seg=14, scale=(0.95, 1.33, 1))
    return a.done(50, (x, 0, HIP))

def person():
    return [person_head(), person_torso(), person_arm(1, "p_armL"), person_arm(-1, "p_armR"), person_leg(1, "p_legL"), person_leg(-1, "p_legR"),
            hair_short(), hair_spiky(), hair_bob(), hair_twin(), hair_pony(), hair_curly(), hair_topbun(), hair_under(),
            p_cap(), hat_beanie(), hat_ribbon(), hat_crown(), hat_flower(), hat_cat(), hat_phones(), hat_horn(),
            acc_glasses(), acc_sun(), acc_band()]

def racket():
    a = Asset("racket")      # 손잡이 아래가 원점, 위(+Z)로 뻗는다
    a.cyl(STEEL, 0.045, 0.04, 0.5, (0, 0, 0.25), seg=10)
    a.cyl(M("grip", "#fff8ea", 0.8), 0.052, 0.052, 0.2, (0, 0, 0.1), seg=10)
    a.torus(CORAL, 0.3, 0.04, (0, 0, 0.84), rot=(math.pi / 2, 0, 0), seg=26, tube=8, scale=(1, 1, 1.2))
    st = M("string", "#fffdf6", 0.6)
    for k in range(-2, 3):
        w = math.sqrt(max(0.01, 1 - (k * 0.1 / 0.3) ** 2))
        a.box(st, (0.012, 0.012, 0.68 * w), (k * 0.1, 0, 0.84), bevel=0)
        a.box(st, (0.56 * w, 0.012, 0.012), (0, 0, 0.84 + k * 0.12), bevel=0)
    return a.done(40)

def pot(a, r=0.38, h=0.5, mat=POT):
    a.lathe(mat, [(r * 0.62, 0), (r * 0.72, 0.02), (r * 0.95, h * 0.82), (r * 1.08, h * 0.84), (r * 1.08, h), (r * 0.92, h), (r * 0.9, h * 0.9)], seg=18, bands=[(h * 0.8, h * 1.01, POT2)])
    a.cyl(SOIL, r * 0.9, r * 0.9, 0.02, (0, 0, h * 0.9), seg=18)

def plant_bush():
    a = Asset("plant_a"); pot(a)
    for i in range(9):
        ang, rr = random.random() * 6.28, random.random() * 0.3
        a.ico([G1, G2, G3][i % 3], 0.24 + random.random() * 0.14, (math.cos(ang) * rr, math.sin(ang) * rr, 0.72 + random.random() * 0.5), sub=2, jitter=0.18, smooth=True)
    return a.done(70)

def plant_blades():
    a = Asset("plant_b"); pot(a, 0.34, 0.46, M("pot_blue", "#5b7bb8", 0.6))
    for i in range(11):
        ang = i * 2.4; tilt = 0.12 + (i % 4) * 0.11; ln = 0.75 + random.random() * 0.55
        tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=True, segments=6, radius1=0.085, radius2=0.012, depth=ln)
        for v in tb.verts:
            t = (v.co.z + ln / 2) / ln
            v.co.x *= 1.5; v.co.y *= 0.35; v.co.y += 0.22 * t * t; v.co.z += ln / 2
        a.add(tb, [G2, G1, G3][i % 3], (math.cos(ang) * 0.08, math.sin(ang) * 0.08, 0.4), (tilt * math.sin(ang), -tilt * math.cos(ang), ang + 1.57))
    return a.done(60)

def plant_flower():
    a = Asset("plant_c"); pot(a, 0.42, 0.42, M("pot_cream", "#f3e2c4", 0.7))
    for i in range(7):
        ang, rr = i * 0.9, 0.12 + random.random() * 0.2
        a.ico([G2, G1][i % 2], 0.22 + random.random() * 0.1, (math.cos(ang) * rr, math.sin(ang) * rr, 0.6 + random.random() * 0.25), sub=2, jitter=0.15, smooth=True)
    cols = [M("fl1", "#ff8fa3", 0.6), M("fl2", "#ffd66b", 0.6), M("fl3", "#ffffff", 0.6)]
    for i in range(12):
        ang, rr, z = random.random() * 6.28, 0.1 + random.random() * 0.3, 0.78 + random.random() * 0.25
        p = (math.cos(ang) * rr, math.sin(ang) * rr, z)
        for k in range(5):
            a.sphere(cols[i % 3], 0.045, (p[0] + math.cos(k * 1.256) * 0.045, p[1] + math.sin(k * 1.256) * 0.045, p[2]), (1, 1, 0.5), seg=8, rings=5)
        a.sphere(YELL if i % 3 else CORAL, 0.03, (p[0], p[1], p[2] + 0.015), seg=8, rings=5)
    return a.done(70)

def bench():
    a = Asset("bench")      # 길이 3 (x), 앉는 높이 0.45, 등받이는 +Y(게임의 -Z, 뒤쪽)
    for y in (-0.2, 0, 0.2):
        a.box(WOOD, (3, 0.17, 0.06), (0, y, 0.45), bevel=0.02)
    for z in (0.72, 0.95):
        a.box(WOOD2, (3, 0.05, 0.17), (0, 0.33, z), rot=(-0.12, 0, 0), bevel=0.02)
    for x in (-1.25, 1.25):
        a.box(STEEL, (0.07, 0.6, 0.06), (x, 0.02, 0.4), bevel=0.01)
        a.box(STEEL, (0.07, 0.06, 0.42), (x, -0.25, 0.2), bevel=0.01)
        a.box(STEEL, (0.07, 0.06, 1.05), (x, 0.3, 0.52), rot=(-0.12, 0, 0), bevel=0.01)
    return a.done()

def tank():
    a = Asset("tank")
    for (x, y) in ((-0.85, -0.85), (0.85, -0.85), (-0.85, 0.85), (0.85, 0.85)):
        a.cyl(STEEL, 0.07, 0.07, 1.4, (x, y, 0.7), seg=8)
    for s in (-1, 1):
        a.box(STEEL, (1.9, 0.06, 0.06), (0, s * 0.85, 0.7), rot=(0, 0.5 * s, 0), bevel=0)
        a.box(STEEL, (0.06, 1.9, 0.06), (s * 0.85, 0, 0.7), rot=(0.5 * s, 0, 0), bevel=0)
    a.cyl(WOOD2, 1.45, 1.45, 0.12, (0, 0, 1.44), seg=24)
    a.lathe(TANKC, [(1.3, 1.5), (1.36, 1.6), (1.36, 3.4), (1.3, 3.5)], seg=28)
    for z in (1.85, 2.5, 3.15):
        a.torus(STEEL, 1.37, 0.035, (0, 0, z), seg=28, tube=6)
    a.lathe(ROOFB, [(1.55, 3.48), (1.5, 3.56), (0.2, 4.25), (0.0, 4.3)], seg=28)
    a.sphere(YELL, 0.12, (0, 0, 4.36), seg=10, rings=6)
    for x in (-0.18, 0.18):
        a.box(METAL, (0.04, 0.04, 3.3), (x, -1.42, 1.75), bevel=0)
    for i in range(10):
        a.box(METAL, (0.36, 0.035, 0.035), (0, -1.42, 0.3 + i * 0.33), bevel=0)
    a.cyl(METAL, 0.07, 0.07, 1.5, (1.0, 0.9, 0.75), seg=8)
    return a.done()

def ac():
    a = Asset("ac")
    a.box(ACW, (1.4, 0.75, 0.95), (0, 0, 0.56), bevel=0.05)
    a.cyl(ACD, 0.36, 0.36, 0.05, (-0.22, -0.385, 0.56), rot=(math.pi / 2, 0, 0), seg=22)
    a.torus(METAL, 0.36, 0.025, (-0.22, -0.4, 0.56), rot=(math.pi / 2, 0, 0), seg=22, tube=6)
    for k in range(4):
        a.box(METAL, (0.66, 0.02, 0.08), (-0.22, -0.415, 0.56), rot=(0, k * 0.785, 0), bevel=0)
    for z in (0.3, 0.42, 0.54, 0.66, 0.78):
        a.box(ACD, (0.3, 0.02, 0.05), (0.42, -0.385, z), bevel=0)
    for x in (-0.5, 0.5):
        a.box(STEEL, (0.12, 0.7, 0.09), (x, 0, 0.045), bevel=0.01)
    return a.done()

def hut():
    a = Asset("hut")      # 옥탑(계단실). 문은 -Y 쪽
    a.box(CREAM, (4.2, 3, 2.8), (0, 0, 1.4), bevel=0.04)
    a.box(CREAM2, (4.7, 3.5, 0.22), (0, 0, 2.9), bevel=0.05)
    a.box(CREAM, (4.5, 3.3, 0.12), (0, 0, 3.05), bevel=0.03)
    a.box(TEAL, (1.05, 0.1, 1.95), (-0.95, -1.5, 0.98), bevel=0.03)
    a.box(M("teal2", "#337a72", 0.6), (0.8, 0.04, 0.7), (-0.95, -1.56, 1.42), bevel=0.02)
    a.sphere(YELL, 0.06, (-0.6, -1.58, 0.95), seg=8, rings=6)
    a.box(WOOD2, (1.3, 0.14, 1.0), (0.95, -1.5, 1.65), bevel=0.03)
    a.box(GLASS, (1.08, 0.06, 0.78), (0.95, -1.56, 1.65), bevel=0.01)
    a.box(WOOD2, (0.05, 0.08, 0.78), (0.95, -1.58, 1.65), bevel=0); a.box(WOOD2, (1.08, 0.08, 0.05), (0.95, -1.58, 1.65), bevel=0)
    # 줄무늬 차양
    for k in range(6):
        a.box(CORAL if k % 2 else M("awn", "#fff8ea", 0.8), (0.25, 0.75, 0.05), (-1.575 + k * 0.25, -1.82, 2.12), rot=(0.42, 0, 0), bevel=0)
    a.sphere(LAMP, 0.1, (0.05, -1.58, 2.25), seg=10, rings=8); a.box(STEEL, (0.08, 0.14, 0.06), (0.05, -1.53, 2.36), bevel=0)
    a.cyl(METAL, 0.16, 0.16, 0.7, (1.5, 0.8, 3.4), seg=10); a.cyl(METAL, 0.24, 0.1, 0.16, (1.5, 0.8, 3.82), seg=10)
    a.box(WOOD, (1.2, 0.5, 0.05), (0.95, -1.75, 1.08), bevel=0.01)      # 창가 선반
    a.ico(G1, 0.16, (0.7, -1.78, 1.26), sub=1, jitter=0.2, smooth=True); a.ico(G3, 0.13, (1.2, -1.78, 1.24), sub=1, jitter=0.2, smooth=True)
    return a.done()

def parasol():
    a = Asset("parasol")
    a.cyl(STEEL, 0.05, 0.05, 2.7, (0, 0, 1.35), seg=8)
    a.cyl(WOOD, 0.75, 0.75, 0.07, (0, 0, 0.8), seg=22); a.cyl(STEEL, 0.3, 0.36, 0.06, (0, 0, 0.03), seg=14)
    tb = bmesh.new(); bmesh.ops.create_cone(tb, cap_ends=False, segments=8, radius1=1.7, radius2=0.04, depth=0.7)
    c1, c2 = a.slot(CORAL), a.slot(M("awn", "#fff8ea", 0.8))
    for i, f in enumerate(tb.faces):
        f.material_index = c1 if i % 2 else c2
        f.smooth = False
    tb.transform(Matrix.Translation((0, 0, 2.75)))
    tmp = bpy.data.meshes.new("tmp"); tb.to_mesh(tmp); tb.free(); a.bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    a.sphere(YELL, 0.08, (0, 0, 3.14), seg=8, rings=6)
    for (x, y) in ((1.15, 0.2), (-0.9, 0.75), (-0.3, -1.15)):
        a.cyl(M("stool", "#7b8fc0", 0.6), 0.27, 0.27, 0.07, (x, y, 0.46), seg=14); a.cyl(STEEL, 0.035, 0.035, 0.44, (x, y, 0.22), seg=8)
    a.cyl(M("cup", "#fffdf6", 0.4), 0.07, 0.055, 0.14, (0.3, 0.2, 0.91), seg=10); a.cyl(YELL, 0.07, 0.055, 0.14, (-0.25, -0.2, 0.91), seg=10)
    return a.done()

def pole():
    a = Asset("pole")
    a.cyl(STEEL, 0.16, 0.2, 0.12, (0, 0, 0.06), seg=12); a.cyl(STEEL, 0.06, 0.05, 4.1, (0, 0, 2.05), seg=10); a.sphere(YELL, 0.1, (0, 0, 4.14), seg=10, rings=6)
    return a.done()

def crate():
    a = Asset("crate")
    a.box(WOOD, (0.9, 0.9, 0.9), (0, 0, 0.45), bevel=0.02)
    for s in (-1, 1):
        for ax in range(2):
            sz = (0.94, 0.08, 0.08) if ax == 0 else (0.08, 0.94, 0.08)
            for z in (0.06, 0.84):
                a.box(WOOD2, sz, ((0, s * 0.43, z) if ax == 0 else (s * 0.43, 0, z)), bevel=0.01)
        for s2 in (-1, 1):
            a.box(WOOD2, (0.08, 0.08, 0.9), (s * 0.43, s2 * 0.43, 0.45), bevel=0.01)
    return a.done()

def pin():
    a = Asset("pin")      # 높이 1, 바닥이 원점
    red = M("pinred", "#ff5d73", 0.4)
    a.lathe(M("pinwhite", "#fffdf6", 0.3), [(0.11, 0), (0.15, 0.03), (0.2, 0.2), (0.2, 0.36), (0.14, 0.56), (0.092, 0.655), (0.084, 0.695), (0.08, 0.725), (0.08, 0.765), (0.09, 0.8), (0.115, 0.86), (0.12, 0.93), (0.075, 0.99), (0.0, 1.0)], seg=20, bands=[(0.66, 0.69, red), (0.73, 0.76, red)])
    return a.done(60)

def building(name, w, d, h, wall, trim, floors, cols, lit=0.45):
    a = Asset(name)      # 바닥 가운데가 원점, 위로 h
    WALL, TRIM = M(name + "_wall", wall, 0.9), M(name + "_trim", trim, 0.85)
    ON = M("win_on", "#ffe9a8", 0.3, emit="#ffd98a", strength=2.2); OFF = M("win_off", "#5b5f8a", 0.3)
    a.box(WALL, (w, d, h), (0, 0, h / 2), bevel=0)
    a.box(TRIM, (w + 0.3, d + 0.3, 0.35), (0, 0, h - 0.1), bevel=0)
    a.box(TRIM, (w + 0.2, d + 0.2, 0.25), (0, 0, h * 0.5), bevel=0)
    fh = (h - 1.2) / floors
    for side in range(4):
        L = w if side % 2 == 0 else d
        cw = L / cols
        for f in range(floors):
            for c in range(cols):
                u = -L / 2 + (c + 0.5) * cw; z = 0.6 + (f + 0.5) * fh
                m = ON if random.random() < lit else OFF
                sz = (cw * 0.52, 0.06, fh * 0.56)
                if side == 0: a.box(m, sz, (u, -d / 2 - 0.01, z), bevel=0)
                elif side == 2: a.box(m, sz, (u, d / 2 + 0.01, z), bevel=0)
                elif side == 1: a.box(m, (0.06, sz[0], sz[2]), (w / 2 + 0.01, u, z), bevel=0)
                else: a.box(m, (0.06, sz[0], sz[2]), (-w / 2 - 0.01, u, z), bevel=0)
    # 옥상 살림
    a.cyl(TANKC, 0.7, 0.7, 1.1, (w * 0.22, d * 0.15, h + 0.75), seg=12); a.cyl(ROOFB, 0.8, 0.05, 0.4, (w * 0.22, d * 0.15, h + 1.5), seg=12)
    a.box(TRIM, (w * 0.3, d * 0.3, 1.0), (-w * 0.2, -d * 0.1, h + 0.5), bevel=0)
    a.cyl(STEEL, 0.04, 0.04, 2.2, (-w * 0.3, d * 0.3, h + 1.1), seg=6)
    return a.done()

people = person()
objs = people + [racket(), plant_bush(), plant_blades(), plant_flower(), bench(), tank(), ac(), hut(), parasol(), pole(), crate(), pin(),
        building("bldg_a", 7, 6, 22, "#eeb690", "#d99a78", 9, 4, 0.5),
        building("bldg_b", 9, 7, 15, "#dc9c88", "#c07f70", 6, 5, 0.4),
        building("bldg_c", 6, 6, 30, "#c98d95", "#a96f7c", 12, 3, 0.55),
        building("bldg_d", 11, 8, 11, "#f3cba2", "#dba97c", 4, 6, 0.35)]

tris = 0
TRI = {}
for o in objs:
    o.data.calc_loop_triangles(); TRI[o.name] = len(o.data.loop_triangles); tris += TRI[o.name]
print("KIT objects", len(objs), "triangles", tris)
core = sum(TRI[n] for n in ("p_head", "p_torso", "p_armL", "p_armR", "p_legL", "p_legR"))
print("PERSON core+hair max", core + max(TRI[n] for n in TRI if n.startswith("hair_")))
print("PERSON core", core, "hair", {n: TRI[n] for n in TRI if n.startswith("hair_")}, "hats", {n: TRI[n] for n in TRI if n.startswith(("hat_", "p_cap", "acc_"))})

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True, export_texcoords=False, export_cameras=False, export_lights=False, export_animations=False)
print("WROTE", OUT, os.path.getsize(OUT) // 1024, "KB")

# ── 미리보기 그림 (귀여운지 눈으로 확인): 인자로 준 파일 이름에 _close / _game / _back 을 붙여 세 장 ──
#   close: 가까이서 본 머리 모양 9가지 + 모자·소품
#   game : 축구·피구 중계 카메라와 같은 높이·거리·노을 조명 (캐릭터가 화면에서 약 40px)
#   back : 위·뒤에서 본 모습 (경기 중 대부분 이렇게 보인다)
if PREVIEW:
    for o in objs:
        o.hide_render = True
    BYN = {o.name: o for o in objs}
    sc = bpy.context.scene
    NM = [0]
    EMIT = {"skin": 0.22, "body": 0.1, "dark": 0.06, "hair": 0.06}      # stage3d.js recolor 와 같은 값(밝기 띄우기)
    def colm(base, hexs):
        NM[0] += 1
        src = MATS[base]; m = src.copy(); m.name = base + "_pv%d" % NM[0]
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*rgb(hexs), 1)
        if base in EMIT:
            b.inputs["Emission Color"].default_value = (*rgb(hexs), 1); b.inputs["Emission Strength"].default_value = EMIT[base]
        return m
    def lighten(hexs, k):
        h = hexs.lstrip("#"); c = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
        return "#" + "".join("%02x" % round(v + (255 - v) * k) for v in c)
    def put(name, mats, parent, loc=None, rx=0.0, rz=0.0, s=1.0):
        src = BYN[name]; o = src.copy(); o.hide_render = False
        sc.collection.objects.link(o)
        for slot in o.material_slots:
            if slot.material and slot.material.name in mats:
                nm = slot.material.name; slot.link = "OBJECT"; slot.material = mats[nm]
        o.parent = parent
        o.location = src.location if loc is None else Vector(loc)
        o.rotation_mode = "YXZ"; o.rotation_euler = (rx, -rz, 0)
        o.scale = (s, s, s)
        return o
    made = []
    def char(x, y, body, dark, skin, hair, style, hat=None, acc=None, pose=None, yaw=0.0, lift=0.0, racket=False, s=1.0):
        pose = pose or {}
        root = bpy.data.objects.new("pv_root", None); sc.collection.objects.link(root)
        root.location = (x, y, lift); root.rotation_euler = (0, 0, yaw); root.scale = (s, s, s)
        body_g = bpy.data.objects.new("pv_body", None); sc.collection.objects.link(body_g); body_g.parent = root
        body_g.rotation_euler = (pose.get("lean", 0), 0, 0)
        mats = {"body": colm("body", body), "dark": colm("dark", dark), "skin": colm("skin", skin), "hair": colm("hair", hair), "hairshine": colm("hairshine", lighten(hair, 0.42))}
        put("p_torso", mats, body_g)
        head = put("p_head", mats, body_g, rx=pose.get("head", 0.06))
        put("hair_" + style, mats, head, loc=(0, 0, 0))
        if hat: put(hat, mats, head, loc=(0, 0, 0))
        if acc: put(acc, mats, head, loc=(0, 0, 0))
        out = 0.12
        aL = put("p_armL", mats, body_g, rx=pose.get("aL", 0), rz=pose.get("zL", out))
        aR = put("p_armR", mats, body_g, rx=pose.get("aR", 0), rz=pose.get("zR", -out))
        put("p_legL", mats, body_g, rx=pose.get("lL", 0))
        put("p_legR", mats, body_g, rx=pose.get("lR", 0))
        if racket:
            put("racket", {}, aR, loc=(0, -0.02, -0.17), rx=math.pi * 0.75, s=0.7)
        made.append(root)
        return root
    SKS = ["#ffe4d0", "#fcd2b0", "#efbb90", "#cf9467", "#93603f"]
    HCS = ["#2f2633", "#5b3a29", "#94603a", "#f0c35c", "#e8743b", "#f78fb3", "#6fa8ff"]
    BODYS = [("#ff9db5", "#e56b8c"), ("#9bd88a", "#5fae55"), ("#ffd66b", "#e3a820"), ("#8ecbff", "#4d9be0"), ("#c3a6ff", "#8a63e0"), ("#fff8ee", "#c9b79f"), ("#c08a62", "#8a5a3c"), ("#ffb067", "#e9772b")]
    run = {"lL": 0.7, "lR": -0.7, "aL": -0.8, "aR": 0.8, "lean": 0.12}
    jump = {"lL": -0.5, "lR": 0.35, "aL": -0.4, "aR": -0.4, "zL": 2.3, "zR": -2.3}
    STY = [("short", None), ("spiky", None), ("bob", None), ("twin", None), ("pony", None), ("curly", None), ("under", "p_cap"), ("under", "hat_beanie"), ("topbun", None)]
    def cast(i):
        b, d = BODYS[i % 8]; st, hat = STY[i % 9]
        return dict(body=b, dark=d, skin=SKS[(i * 2 + 1) % 5], hair=HCS[[1, 0, 3, 2, 4, 1, 0, 2, 5][i % 9]], style=st, hat=hat)
    ACCS = [None, "acc_glasses", "hat_phones", "acc_band", "hat_cat", "hat_flower", "hat_ribbon", "hat_crown", "acc_sun"]

    def clear():
        for r in made:
            for ch in list(r.children_recursive) + [r]:
                bpy.data.objects.remove(ch, do_unlink=True)
        made.clear()
    floorM = M("floor", "#dcb692", 0.9)
    bpy.ops.mesh.primitive_plane_add(size=160, location=(0, 0, 0)); bpy.context.object.data.materials.append(floorM)
    # 노을 조명: three 쪽 hemi(하늘 #ffdcb8 · 땅 #86709c) + 해(#ffb070, 뒤쪽 위 (-17,11,-9) → 블렌더 (-17,9,11))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.1; sun.data.color = rgb("#ffb070")
    sun.rotation_euler = (Vector((0, 0, 0)) - Vector((-17, 9, 11))).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(sun)
    sun.data.angle = math.radians(3)
    w = bpy.data.worlds.new("w"); w.use_nodes = True; nt = w.node_tree
    bg = nt.nodes["Background"]; tex = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); mr = nt.nodes.new("ShaderNodeMapRange"); mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"; nt.links.new(tex.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs["Z"], mr.inputs[0])
    mr.inputs[1].default_value = 0.4; mr.inputs[2].default_value = 0.6
    nt.links.new(mr.outputs[0], mix.inputs[0]); mix.inputs[6].default_value = (*rgb("#86709c"), 1); mix.inputs[7].default_value = (*rgb("#ffdcb8"), 1)
    nt.links.new(mix.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = 1.15; sc.world = w
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH"):
        try:
            sc.render.engine = eng; break
        except Exception:
            pass
    try: sc.view_settings.view_transform = "Standard"
    except Exception: pass
    base, ext = os.path.splitext(PREVIEW)
    def shot(suffix, loc, look, fov=None, lens=None, res=(1600, 900)):
        cam.location = loc
        cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        if fov: cam.data.sensor_fit = "VERTICAL"; cam.data.angle_y = math.radians(fov)
        if lens: cam.data.sensor_fit = "AUTO"; cam.data.lens = lens
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.filepath = base + suffix + ext
        bpy.ops.render.render(write_still=True)
        print("PREVIEW", sc.render.filepath, sc.render.engine)

    # 1) 가까이: 윗줄 머리 모양 9가지, 아랫줄 소품·자세
    for i in range(9):
        c = cast(i); char(-4.4 + i * 1.1, 0, c["body"], c["dark"], c["skin"], c["hair"], c["style"], c["hat"], yaw=0.25 if i % 2 else -0.2)
    for i in range(9):
        c = cast(i + 4); pose = [None, run, jump, None, run, None, jump, None, None][i]
        char(-4.4 + i * 1.1, 1.6, c["body"], c["dark"], c["skin"], c["hair"], c["style"], c["hat"], ACCS[i], pose=pose, yaw=0.3 if i % 2 else -0.3, lift=0.2 if pose is jump else 0, racket=(i == 3))
    shot("_close", (0, -11.5, 3.2), (0, 0.8, 0.7), lens=40)
    # 2) 위·뒤에서
    sun_rot = sun.rotation_euler.copy()
    shot("_back", (0, 11.5, 6.8), (0, 0.8, 0.4), lens=40)
    clear()
    # 3) 게임 카메라: three (0,10.2,16.6)→(0,0,-1.3) fov40 = 블렌더 (0,-16.6,10.2)→(0,1.3,0). 축구·피구 크기 r 0.64 (×0.97)
    k = 0.64 / 0.66
    spots = [(-6, 2), (-3.2, -1), (0, 1.5), (2.8, -2.5), (5.5, 1), (-1.5, -4.5), (7.5, -3), (-7.5, -2.8), (1.5, 4.5), (-4.2, 5)]
    for i, (x, y) in enumerate(spots):
        c = cast(i * 2 + 1)
        char(x, y, c["body"], c["dark"], c["skin"], c["hair"], c["style"], c["hat"], ACCS[i] if i in (2, 5) else None, pose=run if i % 3 == 1 else None, yaw=[0, 0.8, 3.14, -0.6, 1.57, 0.3, 2.4, -1.57, 0, 3.6][i], s=k)
    shot("_game", (0, -16.6, 10.2), (0, 1.3, 0), fov=40, res=(1440, 810))
