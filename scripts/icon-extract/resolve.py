import os, sys, json, re
sys.path.insert(0, os.path.dirname(__file__))
import extract_icons as E

ROOT = E.ROOT
OVR_PATH = os.path.join(os.path.dirname(__file__), 'overrides.json')


def build_resolver(idx):
    pm = E.prefab_map()
    cls = {}  # norm class base -> kanims ; norm id -> kanims
    for c, (ids, ks, root) in pm.items():
        base = re.sub(r'Config$', '', c)
        cls.setdefault(E.norm(base), []).append((ks, root))
        for i in ids:
            cls.setdefault(E.norm(i), []).append((ks, root))
    kn = {}
    for k in idx.k:
        base = k[3:] if k.startswith('IR:') else k
        kn.setdefault(E.norm(base), []).append(k)
        z = idx.k[k].get('zipstem')
        if z:
            kn.setdefault(E.norm(z), []).append(k)
    ovr = json.load(open(OVR_PATH, encoding='utf-8')) if os.path.exists(OVR_PATH) else {}

    def prefer(cands, ir):
        if not cands:
            return None
        c2 = [c for c in cands if c.startswith('IR:') == ir]
        return (c2 or cands)[0]

    def pick_from_cfg(entries, ir, cat):
        for ks, root in entries:
            for k in ks:
                if cat in ('critter', 'plant') and re.match(r'^(egg|baby|seed)_', k):
                    continue
                for cand in kn.get(E.norm(k), []):
                    return prefer(kn[E.norm(k)], ir)
        return None

    def resolve(it):
        cat = it['category']; ir = it['dlc'] == 'industrial_rev'
        key = it['key']
        if key in ovr:
            o = ovr[key]
            if isinstance(o, dict) and o.get('skip'):
                return None, None, 'skip'
            return (o['kanim'] if isinstance(o, dict) else o), (o.get('anim') if isinstance(o, dict) else None), 'override'
        raw_id = re.sub(r'^(ir_|plant_)', '', it['id'])
        names = [it['gamePrefabId'], raw_id, it['enName']]
        if ir:
            # IR: prefer direct kanim name matches first
            for n in [raw_id, it['gamePrefabId'], it['enName']]:
                c = prefer(kn.get(E.norm(n), []), True)
                if c: return c, None, 'ir-direct'
        for n in names:
            e = cls.get(E.norm(n))
            if e:
                k = pick_from_cfg(e, ir, cat)
                if k: return k, None, 'cfg'
        for n in names:
            c = prefer(kn.get(E.norm(n), []), ir)
            if c: return c, None, 'direct'
        # fuzzy
        if it['key'] in ovr:
            return None, None, None
        best = fuzzy(it)
        if best and best[1] >= 0.88:
            return best[0], None, 'fuzzy%.2f' % best[1]
        return None, None, None

    import difflib
    pool = {}
    for n, e in cls.items():
        pool[n] = ('cfg', e)
    for n, ks in kn.items():
        pool.setdefault(n, ('kn', ks))
    poolkeys = list(pool)

    def fuzzy(it, n=3):
        cat = it['category']; ir = it['dlc'] == 'industrial_rev'
        qs = {E.norm(re.sub(r'^(ir_|plant_)', '', it['id'])), E.norm(it['gamePrefabId']), E.norm(it['enName'].split('(')[0])}
        res = {}
        for q in qs:
            if not q: continue
            for m in difflib.get_close_matches(q, poolkeys, n=n, cutoff=0.6):
                r = difflib.SequenceMatcher(None, q, m).ratio()
                kind, v = pool[m]
                k = pick_from_cfg(v, ir, cat) if kind == 'cfg' else prefer(v, ir)
                if k and (k not in res or res[k] < r): res[k] = r
        L = sorted(res.items(), key=lambda x: -x[1])
        if not L: return None
        fuzzy.top = L[:n]
        return L[0]

    resolve.fuzzy = fuzzy
    return resolve


def fuzzy_top(r):
    return r.fuzzy.top


if __name__ == '__main__':
    idx = E.Index(); idx.add_game(); idx.add_mod()
    print('kanims indexed:', len(idx.k))
    man = json.load(open(os.path.join(ROOT, 'shared', 'icons-manifest.json'), encoding='utf-8'))['items']
    resolve = build_resolver(idx)
    out = {}; miss = []
    for it in man:
        k, a, how = resolve(it)
        out[it['key']] = {'kanim': k, 'how': how}
        if not k:
            miss.append(it); f = resolve.fuzzy(it)
            out[it['key']]['cands'] = [(a, round(b, 2)) for a, b in (fuzzy_top(resolve) if f else [])]
    import collections
    print('resolved', len(man) - len(miss), '/', len(man))
    print(collections.Counter(m['category'] for m in miss))
    json.dump(out, open(os.path.join(ROOT, 'scratch', 'resolved.json'), 'w'), indent=1)
    json.dump([[m['category'], m['dlc'], m['key'], m['gamePrefabId'], m['enName']] for m in miss],
              open(os.path.join(ROOT, 'scratch', 'unresolved.json'), 'w'), ensure_ascii=False, indent=0)
    json.dump(out, open(os.path.join(ROOT, 'scratch', 'resolved.json'), 'w'), indent=1)
