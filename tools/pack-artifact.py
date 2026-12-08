"""Repack a `vite build --mode artifact` output for hosts that serve only web file types.

The host's content-security policy blocks fetching data: URIs, so each model becomes
glTF JSON carrying its single binary buffer as base64 in a "_bin" field; the client
decodes it and assembles an in-memory GLB (see Assets.loadGLTF).
- .gltf + .bin  -> .gltf.json
- .glb          -> .glb.json
- .hdr          -> .hdr.json  ({"b64": ...}, decoded client-side by RGBELoader.parse)
- textures are downscaled (512px props, 1k ground, 2k facades) and re-encoded to keep the upload small;
  painted-room strips (assets/rooms/) are left as painted.
Usage: python3 tools/pack-artifact.py dist out_dir [keep]
  keep: optional comma list of asset folders to ship (e.g. chars,hdri,models/service_pistol,rooms/test);
        every other folder under assets/ that holds no build output is dropped
"""
import base64, json, os, shutil, struct, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
shutil.rmtree(out, ignore_errors=True)
shutil.copytree(src, out)

if len(sys.argv) > 3:
    keep = [k.strip('/') for k in sys.argv[3].split(',') if k]
    adir = os.path.join(out, 'assets')
    for root, dirs, files in os.walk(adir, topdown=False):
        rel = os.path.relpath(root, adir).replace(os.sep, '/')
        if rel == '.': continue
        if not any(rel == k or rel.startswith(k + '/') or k.startswith(rel + '/') for k in keep):
            shutil.rmtree(root)

def b64(b):
    return base64.b64encode(b).decode()

for root, _, files in os.walk(out):
    for f in files:
        p = os.path.join(root, f)
        low = f.lower()
        if low.endswith('.gltf'):
            g = json.load(open(p))
            assert len(g.get('buffers', [])) == 1, f'{p}: expected one buffer'
            bp = os.path.join(root, g['buffers'][0].pop('uri'))
            g['_bin'] = b64(open(bp, 'rb').read())
            os.remove(bp)
            json.dump(g, open(p + '.json', 'w'), separators=(',', ':'))
            os.remove(p)
        elif low.endswith('.glb'):
            b = open(p, 'rb').read()
            off = 12; js = None; binc = b''
            while off < len(b):
                ln, typ = struct.unpack_from('<II', b, off)
                chunk = b[off + 8: off + 8 + ln]
                if typ == 0x4E4F534A: js = json.loads(chunk)
                elif typ == 0x004E4942: binc = chunk
                off += 8 + ln
            assert len(js['buffers']) == 1, f'{p}: expected one buffer'
            js['_bin'] = b64(binc)
            json.dump(js, open(p + '.json', 'w'), separators=(',', ':'))
            os.remove(p)
        elif low.endswith('.hdr'):
            json.dump({'b64': base64.b64encode(open(p, 'rb').read()).decode()}, open(p + '.json', 'w'))
            os.remove(p)

for root, _, files in os.walk(out):
    for f in files:
        p = os.path.join(root, f)
        if f.lower().endswith(('.jpg', '.jpeg', '.png')) and '/rooms/' not in p.replace(os.sep, '/'):
            im = Image.open(p)
            cap = 2048 if ('facade' in p or 'fire_escape' in p) else 1024 if '/textures/' in p.split('models')[0] else 512
            if max(im.size) > cap:
                k = cap / max(im.size); im = im.resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS)
            if f.lower().endswith('.png'): im.save(p, 'PNG', optimize=True)
            else: im.convert('RGB').save(p, 'JPEG', quality=78, optimize=True)

total = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(out) for f in fs)
print(f'packed {out}: {total / 1048576:.1f} MiB')
