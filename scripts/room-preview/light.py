import sys, numpy as np
from PIL import Image, ImageFilter
# usage: light.py src.jpg out-light.webp blur strength [x0 y0 x1 y1]  (the hanging area, as fractions)
src, out, blur, strength = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
x0, y0, x1, y1 = (float(v) for v in sys.argv[5:9]) if len(sys.argv) > 8 else (.15, .1, .85, .65)
im = Image.open(src).convert("RGB")
L = im.convert("L").resize((800, 1000), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
a = np.asarray(L).astype(np.float32)
h, w = a.shape
top = np.percentile(a[int(h * y0):int(h * y1), int(w * x0):int(w * x1)], 97)
r = np.clip(a / max(top, 1), 0, 1)
r = 1 - strength * (1 - r)
Image.fromarray((r * 255).round().astype(np.uint8), "L").save(out, "WEBP", quality=82)
area = r[int(h * y0):int(h * y1), int(w * x0):int(w * x1)]
print(out, 'area min', round(float(area.min()), 2), 'mean', round(float(area.mean()), 2))
