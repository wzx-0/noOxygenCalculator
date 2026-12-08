import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import extract_icons as E
from resolve import build_resolver
from PIL import Image, ImageDraw

ROOT = E.ROOT
idx = E.Index(); idx.add_game(); idx.add_mod()
man = json.load(open(os.path.join(ROOT, 'shared', 'icons-manifest.json'), encoding='utf-8'))['items']
resolve = build_resolver(idx)
report = {}; sheets = {}
cache = {}
for it in man:
    k, a, how = resolve(it)
    if not k:
        report[it['key']] = {'status': 'unresolved'}; continue
    try:
        img, an = E.render(idx, k, it['category'], a)
    except Exception as e:
        report[it['key']] = {'status': 'error', 'kanim': k, 'err': str(e)[:120]}; continue
    if img is None:
        report[it['key']] = {'status': 'empty', 'kanim': k}; continue
    folder = E.FOLDER[it['category']]
    p = os.path.join(E.OUT, folder, it['id'] + '.png')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    img.save(p)
    report[it['key']] = {'status': 'ok', 'kanim': k, 'anim': an, 'how': how}
    sheets.setdefault(it['category'], []).append((it['id'], k, img))
json.dump(report, open(os.path.join(ROOT, 'scratch', 'extract_report.json'), 'w'), indent=1)
os.makedirs(os.path.join(ROOT, 'scratch', 'sheets'), exist_ok=True)
for cat, L in sheets.items():
    for part in range(0, len(L), 48):
        chunk = L[part:part + 48]
        cols = 8; rows = (len(chunk) + cols - 1) // cols
        W = 150
        sh = Image.new('RGBA', (cols * W, rows * 150), (60, 60, 70, 255))
        d = ImageDraw.Draw(sh)
        for i, (id_, k, img) in enumerate(chunk):
            x, y = (i % cols) * W, (i // cols) * 150
            sh.alpha_composite(img, (x + 11, y))
            d.text((x + 2, y + 130), id_[:24], fill=(255, 255, 255, 255))
            d.text((x + 2, y + 140), ('->' + k)[:24], fill=(255, 220, 120, 255))
        sh.convert('RGB').save(os.path.join(ROOT, 'scratch', 'sheets', f'{cat}_{part // 48}.png'))
import collections
print(collections.Counter(v['status'] for v in report.values()))
