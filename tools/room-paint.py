#!/usr/bin/env python3
"""Painted-room helper: seed screens for seamless generation, then stitch the painted screens into the strip texture.

  python3 tools/room-paint.py seed  <room> <k>   -> art/rooms/<room>/seeds/screen_<k>.png
      guide screen k with its left overlap replaced by the right edge of painted screen k-1, so the generator
      continues the previous painting instead of starting over (the seam then only needs a short crossfade)
  python3 tools/room-paint.py stitch <room>      -> public/assets/rooms/<room>/paint.jpg
      painted screens (art/rooms/<room>/paint/screen_<k>.png, any size) resized to the chunk size and crossfaded
      across each overlap into one strip, exactly the size of the guide strip
  python3 tools/room-paint.py overlay <room>     -> art/rooms/<room>/check_overlay.jpg  (painting with guide lines on top)
"""
import json, os, sys
from PIL import Image, ImageChops, ImageFilter

def layout(room):
    with open(f'art/rooms/{room}/guides/layout.json') as f: return json.load(f)

def painted(room, k, size):
    p = f'art/rooms/{room}/paint/screen_{k}.png'
    if not os.path.exists(p): p = f'art/rooms/{room}/guides/screen_{k}.png'   # not painted yet: show the guide
    return Image.open(p).convert('RGB').resize((size, size), Image.LANCZOS)

def seed(room, k):
    lo = layout(room); s = lo['strip']; n = s['chunk']; ov = n - s['stride']
    guide = Image.open(f'art/rooms/{room}/guides/screen_{k}.png').convert('RGB')
    prev = painted(room, k - 1, n).crop((n - ov, 0, n, n))
    feather = 48
    mask = Image.new('L', (ov, n), 255)
    for x in range(ov - feather, ov): mask.paste(int(255 * (ov - x) / feather), (x, 0, x + 1, n))
    guide.paste(prev, (0, 0), mask)
    os.makedirs(f'art/rooms/{room}/seeds', exist_ok=True)
    out = f'art/rooms/{room}/seeds/screen_{k}.png'
    guide.save(out); print(out)

def stitch(room):
    lo = layout(room); s = lo['strip']; n = s['chunk']; W, H = lo['layout']['W'], lo['layout']['H']
    strip = Image.new('RGB', (W, H))
    for k, x in enumerate(lo['screens']):
        img = painted(room, k, n)
        if n != H: img = img.resize((n, H), Image.LANCZOS)
        if k == 0: strip.paste(img, (x, 0)); continue
        ov = lo['screens'][k - 1] + n - x
        mask = Image.new('L', (n, H), 255)
        for i in range(ov): mask.paste(int(255 * (i + 0.5) / ov), (i, 0, i + 1, H))
        strip.paste(img, (x, 0), mask)
    os.makedirs(f'public/assets/rooms/{room}', exist_ok=True)
    out = f'public/assets/rooms/{room}/paint.jpg'
    strip.save(out, quality=90, subsampling=0); print(out, strip.size)

def overlay(room):
    paint = Image.open(f'public/assets/rooms/{room}/paint.jpg').convert('RGB')
    guide = Image.open(f'art/rooms/{room}/guides/strip.png').convert('L').resize(paint.size)
    edges = guide.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 40 else 0)
    cyan = Image.new('RGB', paint.size, (0, 255, 255))
    out = Image.composite(cyan, paint, edges)
    out.save(f'art/rooms/{room}/check_overlay.jpg', quality=88); print(f'art/rooms/{room}/check_overlay.jpg')

if __name__ == '__main__':
    cmd, room = sys.argv[1], sys.argv[2]
    {'seed': lambda: seed(room, int(sys.argv[3])), 'stitch': lambda: stitch(room), 'overlay': lambda: overlay(room)}[cmd]()
