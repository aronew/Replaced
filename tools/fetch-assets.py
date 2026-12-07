#!/usr/bin/env python3
"""Download CC0 assets (Poly Haven models/textures/HDRI, three.js example characters) into public/assets."""
import json, os, sys, urllib.request, concurrent.futures as cf
opener = urllib.request.build_opener(); opener.addheaders = [('User-Agent', 'asset-fetch/1.0')]; urllib.request.install_opener(opener)
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
MODELS = ['street_lamp_01','street_lamp_02','concrete_road_barrier','concrete_road_barrier_02','metal_trash_can',
  'exterior_aircon_unit','rollershutter_door',
  'utility_box_01','utility_box_02','service_pistol','covered_car','old_tyre','trashbag',
  'modular_urban_apartments_facade','modular_factory_facade','modular_fire_escape','fire_hydrant','barrel_stove',
  'water_manhole_cover','security_light','Barrel_01','cardboard_box_01',]
TEXTURES = ['asphalt_02','concrete_wall_008','rusty_metal_02','metal_plate']
HDRI = 'dikhololo_night'
def get(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 0: return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    urllib.request.urlretrieve(url, dst)
def api(path): return json.load(urllib.request.urlopen('https://api.polyhaven.com/' + path))
jobs = []
for m in MODELS:
    try:
        f = api('files/' + m)['gltf']
        res = '2k' if 'facade' in m or 'fire_escape' in m else '1k'
        g = f.get(res) or f['1k']
        g = g['gltf']; d = os.path.join(ROOT, 'models', m)
        jobs.append((g['url'], os.path.join(d, m + '.gltf')))
        for rel, inc in g['include'].items(): jobs.append((inc['url'], os.path.join(d, rel)))
    except Exception as e: print('skip', m, e)
for t in TEXTURES:
    try:
        f = api('files/' + t)
        for k, name in [('Diffuse','diff'),('nor_gl','nor'),('arm','arm'),('Rough','rough')]:
            if k in f and '2k' in f[k]:
                fmt = 'jpg' if 'jpg' in f[k]['2k'] else 'png'
                jobs.append((f[k]['2k'][fmt]['url'], os.path.join(ROOT, 'textures', t, f'{name}.{fmt}')))
    except Exception as e: print('skip', t, e)
try:
    jobs.append((api('files/' + HDRI)['hdri']['1k']['hdr']['url'], os.path.join(ROOT, 'hdri', 'night.hdr')))
except Exception as e: print('skip hdri', e)
for n in ['Xbot.glb', 'Soldier.glb']:
    jobs.append(('https://threejs.org/examples/models/gltf/' + n, os.path.join(ROOT, 'chars', n)))
with cf.ThreadPoolExecutor(12) as ex:
    for (u, d), r in zip(jobs, ex.map(lambda j: (get(*j), None)[1] if True else None, jobs)): pass
print('done', len(jobs))
