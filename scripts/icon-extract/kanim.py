"""Klei kanim (BILD/ANIM) parser + single-frame renderer used to extract entity icons."""
import struct
from PIL import Image


class R:
    def __init__(self, b):
        self.b, self.p = b, 0

    def i(self):
        v = struct.unpack_from('<i', self.b, self.p)[0]; self.p += 4; return v

    def f(self):
        v = struct.unpack_from('<f', self.b, self.p)[0]; self.p += 4; return v

    def s(self):
        n = self.i(); v = self.b[self.p:self.p + n].decode('utf-8', 'replace'); self.p += n; return v


def parse_build(data):
    r = R(data)
    assert data[:4] == b'BILD'; r.p = 4
    r.i(); nsym = r.i(); r.i(); name = r.s()
    syms = {}
    for _ in range(nsym):
        h = r.i(); r.i(); r.i(); r.i(); nf = r.i()
        frames = []
        for _ in range(nf):
            fn = r.i(); r.i(); idx = r.i()
            px, py, w, h2 = r.f(), r.f(), r.f(), r.f()
            u1, v1, u2, v2 = r.f(), r.f(), r.f(), r.f()
            frames.append((fn, idx, px, py, w, h2, u1, v1, u2, v2))
        syms[h] = frames
    names = {}
    try:
        for _ in range(r.i()):
            h = r.i(); names[h] = r.s()
    except Exception:
        pass
    return {'name': name, 'symbols': syms, 'names': names}


def parse_anim(data):
    r = R(data)
    assert data[:4] == b'ANIM'; r.p = 4
    r.i(); r.i(); r.i(); na = r.i()
    anims = {}
    for _ in range(na):
        name = r.s(); r.i(); r.f(); nf = r.i()
        frames = []
        for _ in range(nf):
            bb = (r.f(), r.f(), r.f(), r.f()); ne = r.i()
            els = []
            for _ in range(ne):
                img, idx, layer, flags = r.i(), r.i(), r.i(), r.i()
                a, b, g, rr = r.f(), r.f(), r.f(), r.f()
                m = [r.f() for _ in range(6)]
                order = r.f()
                els.append((img, idx, layer, flags, (rr, g, b, a), m, order))
            frames.append((bb, els))
        anims[name] = frames
    return anims


def render_frame(build, textures, frame_els, out_px=128, scale=1.0, mat_order=0, flipy=True, vmode=0, stats=None):
    """Compose one anim frame. textures: list of PIL RGBA images indexed by buildImageIdx."""
    quads = []
    for (img, idx, layer, flags, col, m, order) in frame_els:
        fr = build['symbols'].get(img)
        if not fr:
            continue
        _nm = build['names'].get(img, '')
        if _nm.split('/')[-1].lower().startswith(('snapto', 'tag')):
            continue
        cand = [f for f in fr if f[0] <= idx]
        f = cand[-1] if cand else fr[0]
        if idx >= 0 and not any(x[0] == idx for x in fr):
            f = cand[-1] if cand else fr[0]
        _, bidx, px, py, w, h, u1, v1, u2, v2 = f
        if bidx >= len(textures) or w <= 0 or h <= 0:
            continue
        quads.append((order, textures[bidx], px, py, w, h, u1, v1, u2, v2, m, col))
    if not quads:
        return None
    # collect transformed corners to find bounds
    def xf(m, x, y):
        a, b, c, d, tx, ty = m
        return (a * x + c * y + tx, b * x + d * y + ty)

    placed = []
    minx = miny = 1e9; maxx = maxy = -1e9
    for q in quads:
        order, tex, px, py, w, h, u1, v1, u2, v2, m, col = q
        corners = [xf(m, px + sx * w / 2, py + sy * h / 2) for sx in (-1, 1) for sy in (-1, 1)]
        for x, y in corners:
            minx, maxx = min(minx, x), max(maxx, x); miny, maxy = min(miny, y), max(maxy, y)
        placed.append(q)
    W = max(1, int(maxx - minx + 2)); H = max(1, int(maxy - miny + 2))
    if W * H > 4096 * 4096:
        return None
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for q in sorted(placed, key=lambda q: -q[0]):
        order, tex, px, py, w, h, u1, v1, u2, v2, m, col = q
        TW, TH = tex.size
        if vmode == 0:
            box = (int(round(u1 * TW)), int(round((1 - v2) * TH)), int(round(u2 * TW)), int(round((1 - v1) * TH)))
        else:
            box = (int(round(u1 * TW)), int(round(v1 * TH)), int(round(u2 * TW)), int(round(v2 * TH)))
        box = (max(0, box[0]), max(0, box[1]), min(TW, box[2]), min(TH, box[3]))
        if box[2] <= box[0] or box[3] <= box[1]:
            continue
        crop = tex.crop(box)
        if stats is not None:
            al = crop.split()[3].point(lambda v: 255 if v > 40 else 0)
            cw_, ch_ = al.size
            if cw_ > 2 and ch_ > 2:
                bd_ = 0
                for strip in (al.crop((0, 0, cw_, 1)), al.crop((0, ch_ - 1, cw_, ch_)), al.crop((0, 0, 1, ch_)), al.crop((cw_ - 1, 0, cw_, ch_))):
                    bd_ += sum(1 for v in strip.getdata() if v)
                stats['border'] = stats.get('border', 0) + bd_
                stats['area'] = stats.get('area', 0) + sum(1 for v in al.getdata() if v)
        cw, ch = crop.size
        a, b, c, d, tx, ty = m
        # sprite pixel (i,j) -> local (px + (i/cw-.5)*w, py + (j/ch-.5)*h) -> screen
        # screen = M*local ; build affine pixel->canvas then invert for PIL
        sx_, sy_ = w / cw, h / ch
        # local x = px - w/2 + i*sx_ ; local y = py - h/2 + j*sy_
        lx0, ly0 = px - w / 2, py - h / 2
        A = a * sx_; B = c * sy_; C = a * lx0 + c * ly0 + tx - minx + 1
        D = b * sx_; E = d * sy_; F = b * lx0 + d * ly0 + ty - miny + 1
        det = A * E - B * D
        if abs(det) < 1e-9:
            continue
        ia, ib, ic = E / det, -B / det, 0
        ida, ide = -D / det, A / det
        ic = -(ia * C + ib * F); idf = -(ida * C + ide * F)
        layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        tmp = crop.transform((W, H), Image.AFFINE, (ia, ib, ic, ida, ide, idf), resample=Image.BILINEAR)
        r_, g_, b_, a_ = col
        if (r_, g_, b_, a_) != (1.0, 1.0, 1.0, 1.0):
            px_ = tmp.split()
            tmp = Image.merge('RGBA', (px_[0].point(lambda v: int(v * r_)), px_[1].point(lambda v: int(v * g_)),
                                       px_[2].point(lambda v: int(v * b_)), px_[3].point(lambda v: int(v * a_))))
        canvas = Image.alpha_composite(canvas, tmp)
    bb = canvas.getbbox()
    if not bb:
        return None
    canvas = canvas.crop(bb)
    s = (out_px - 8) / max(canvas.size)
    nw, nh = max(1, round(canvas.width * s)), max(1, round(canvas.height * s))
    canvas = canvas.resize((nw, nh), Image.LANCZOS)
    final = Image.new('RGBA', (out_px, out_px), (0, 0, 0, 0))
    final.paste(canvas, ((out_px - nw) // 2, (out_px - nh) // 2))
    return final


def render_best(build, textures, frame_els, out_px=128):
    res = []
    for vm in (0, 1):
        st = {}
        im = render_frame(build, textures, frame_els, out_px=out_px, vmode=vm, stats=st)
        res.append((st.get('border', 1e9), -st.get('area', 0), vm, im))
    res = [r for r in res if r[3] is not None]
    if not res:
        return None
    res.sort(key=lambda r: (r[0], r[1]))
    return res[0][3]
