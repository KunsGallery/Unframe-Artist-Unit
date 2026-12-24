import sys, numpy as np
from PIL import Image, ImageFilter
# front.py name x0 x1 y0 y1 smin : green leaves inside the box become the front cut-out
n, x0, x1, y0, y1, smin = sys.argv[1], *map(int, sys.argv[2:6]), float(sys.argv[6])
im = Image.open(f'src/{n}.jpg').convert('RGB')
hsv = np.asarray(im.convert('HSV')).astype(np.float32)
h, s = hsv[...,0]*360/255, hsv[...,1]/255
m = ((h > 55) & (h < 175) & (s > smin)).astype(np.uint8) * 255
box = np.zeros_like(m); box[y0:y1, x0:x1] = 1; m = m * box
mask = Image.fromarray(m).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
out = im.convert('RGBA'); out.putalpha(mask); out.save(f'build/{n}-front.webp', 'WEBP', quality=85)
prev = Image.new('RGB', im.size, (255, 0, 255)); prev.paste(im, mask=mask); prev.resize((320, 400)).save(f'/tmp/front-{n}.jpg')
print(n, round(float((np.asarray(mask) > 128).mean()), 3))
