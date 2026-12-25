"""Index every kanim (game, DLC bundles, Industrial Revolution mod zips) and render entity icons.

Usage: python scripts/icon-extract/extract_icons.py [--report-only]
Outputs PNGs under public/icons/<category>/<fileBase>.png and scratch/icon_report.json
"""
import os, re, sys, io, json, glob, zipfile
sys.path.insert(0, os.path.dirname(__file__))
import UnityPy
from PIL import Image
import kanim

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GAME = r'C:\Program Files (x86)\Steam\steamapps\common\OxygenNotIncluded\OxygenNotIncluded_Data'
IRMOD = os.path.expandvars(r'%USERPROFILE%\Documents\Klei\OxygenNotIncluded\mods\Steam\3557584850')
OUT = os.path.join(ROOT, 'scratch', 'icon-staging', 'icons')
FOLDER = {'building': 'buildings', 'critter': 'critters', 'plant': 'plants', 'material': 'materials', 'geyser': 'geysers'}


def norm(s):
    return re.sub(r'[^a-z0-9]', '', (s or '').lower())


def to_bytes(x):
    return x.encode('utf-8', 'surrogateescape') if isinstance(x, str) else bytes(x)


class Index:
    def __init__(self):
        self.k = {}  # kanim name -> loader dict

    def add_game(self):
        files = ['sharedassets0.assets', 'resources.assets', 'sharedassets2.assets']
        sa = os.path.join(GAME, 'StreamingAssets')
        files += ['StreamingAssets/' + f for f in sorted(os.listdir(sa)) if f.endswith('_bundle') and not f.startswith('hires')]
        for f in files:
            env = UnityPy.load(os.path.join(GAME, f))
            tmp = {}
            for o in env.objects:
                t = o.type.name
                if t == 'TextAsset':
                    n = o.read().m_Name
                    if n.endswith('_build'):
                        tmp.setdefault(n[:-6], {})['build'] = o
                    elif n.endswith('_anim'):
                        tmp.setdefault(n[:-5], {})['anim'] = o
                elif t == 'Texture2D':
                    n = o.read().m_Name
                    m = re.match(r'^(.*)_(\d+)$', n)
                    if m:
                        tmp.setdefault(m.group(1), {}).setdefault('tex', {})[int(m.group(2))] = o
            for n, d in tmp.items():
                if 'build' in d and 'anim' in d and d.get('tex') and n not in self.k:
                    d['src'] = 'game:' + os.path.basename(f)
                    self.k[n] = d

    def add_mod(self):
        for z in sorted(glob.glob(IRMOD + '/anim_packed/**/*.zip', recursive=True)):
            zf = zipfile.ZipFile(z)
            names = zf.namelist()
            for n in names:
                if n.endswith('_build.bytes'):
                    base = n[:-len('_build.bytes')]
                    tex = {}
                    for m in names:
                        mm = re.match(r'^' + re.escape(base) + r'(?:_(\d+))?\.(dds|png)$', m)
                        if mm:
                            tex[int(mm.group(1) or 0)] = m
                    if (base + '_anim.bytes') in names and tex:
                        zipstem = os.path.basename(z)[:-4]
                        entry = {
                            'zip': z,
                            'build': n,
                            'anim': base + '_anim.bytes',
                            'tex': tex,
                            'src': 'ir:' + os.path.basename(z),
                            'zipstem': zipstem,
                        }
                        # Index primarily by zipstem (exact kanim name in C# Config) so distinct zips
                        # sharing an internal build name (e.g. crudeoil_refinery vs crudeoil_refinery_staged,
                        # small_liquid_reservoir vs small_liquid_reservoir_buildmenu) never overwrite each other.
                        self.k['IR:' + zipstem] = entry
                        if ('IR:' + base) not in self.k:
                            self.k['IR:' + base] = entry

    def load(self, name):
        d = self.k[name]
        if 'zip' in d:
            zf = zipfile.ZipFile(d['zip'])
            b = zf.read(d['build']); a = zf.read(d['anim'])
            tex = []
            for i in sorted(d['tex']):
                tname = d['tex'][i]
                im = Image.open(io.BytesIO(zf.read(tname))).convert('RGBA')
                # ONI mod .dds textures are stored bottom-up (OpenGL convention); flip to top-down PIL
                # so every cropped quad is upright when sampled with vmode=1 (v1..v2).
                if tname.lower().endswith('.dds'):
                    im = im.transpose(Image.FLIP_TOP_BOTTOM)
                tex.append(im)
            return b, a, tex
        b = to_bytes(d['build'].read().m_Script); a = to_bytes(d['anim'].read().m_Script)
        tex = [d['tex'][i].read().image.convert('RGBA') for i in sorted(d['tex'])]
        return b, a, tex


def prefab_map():
    res = {}
    for root in ('scratch/decomp', 'scratch/decomp_ir'):
        for p in glob.glob(os.path.join(ROOT, root, '**', '*.cs'), recursive=True):
            s = open(p, encoding='utf-8', errors='ignore').read()
            ks = list(dict.fromkeys(re.findall(r'"([A-Za-z0-9_]+)_kanim"', s)))
            if not ks:
                continue
            ids = re.findall(r'string\s+[A-Za-z_]*(?:ID|Id|id)\s*=\s*"([A-Za-z0-9_]+)"', s)
            res[os.path.basename(p)[:-3]] = (ids, ks, root)
    return res


ANIM_PREF = {
    'building': ['ui', 'off', 'on', 'idle', 'place', 'working_loop'],
    'critter': ['idle_loop', 'idle', 'idle_loop_1', 'walk_loop', 'ui', 'idle_full', 'grown'],
    'plant': ['idle_full', 'grown', 'ui', 'idle', 'idle_loop', 'full_loop', 'harvest', 'grow_seed'],
    'geyser': ['ui', 'inactive', 'erupt'],
    'material': ['ui', 'idle', 'off', 'idle_loop', 'on'],
}


def pick_anim(anims, cat, override=None):
    for n in ([override] if override else []) + ANIM_PREF[cat]:
        if n in anims and anims[n] and anims[n][0][1]:
            return n
    for n, fr in anims.items():
        if fr and fr[0][1]:
            return n
    return None


def _sym_hash(bd, name):
    for h, n in bd['names'].items():
        if n == name and h in bd['symbols']:
            return h
    return None


def render(idx, kname, cat, anim_override=None, size=128):
    b, a, tex = idx.load(kname)
    bd = kanim.parse_build(b); an = kanim.parse_anim(a)

    def alt_build():
        for alt in (kname + '_build',):
            if alt in idx.k and alt != kname:
                b2, _a2, tex2 = idx.load(alt)
                return kanim.parse_build(b2), tex2
        return None, None

    # symbol mode: render a single "ui" symbol of the build (used for variant creatures)
    sym = None
    if anim_override and anim_override.startswith('sym:'):
        sym = anim_override[4:]; anim_override = None
    elif cat == 'critter':
        sym = 'ui'
    if sym:
        for cand_bd, cand_tex in [(bd, tex), alt_build()]:
            if not cand_bd:
                continue
            h = _sym_hash(cand_bd, sym)
            if h is not None:
                els = [(h, 0, 0, 0, (1.0, 1.0, 1.0, 1.0), [1.0, 0.0, 0.0, 1.0, 0.0, 0.0], 0.0)]
                im = kanim.render_best(cand_bd, cand_tex, els, out_px=size)
                if im is not None:
                    return im, 'sym:' + sym
        if anim_override is None and cat != 'critter':
            pass
    an_name = pick_anim(an, cat, anim_override)
    if not an_name:
        return None, None
    els = an[an_name][0][1]

    def cov(bd_):
        return sum(1 for e in els if e[0] in bd_['symbols']) / max(1, len(els))

    if cov(bd) < 0.99:
        bd2, tex2 = alt_build()
        if bd2 and cov(bd2) > cov(bd):
            bd, tex = bd2, tex2
    return kanim.render_best(bd, tex, els, out_px=size), an_name
