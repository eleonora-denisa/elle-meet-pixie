"""Build eye-socket masks from the original Pixie artwork.

Usage: python extract_eye_masks.py <pixie.png> <out_dir>
Requires numpy, scipy, pillow. Outputs:
  eye-mask.png    R = left eye opening, G = right eye opening (soft edges)
  eye-debug.png   visual overlay for manual review
"""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

src, out = sys.argv[1], sys.argv[2]
img = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255.0
H, W, _ = img.shape
mx = img.max(-1); mn = img.min(-1)
sat = np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0)
val = mx

# Non-fur pixels (sclera sat 0.35-0.52, fur sat > 0.65): desaturated (sclera / highlights) or dark (iris / lash rim)
nonfur = (sat < 0.58) | (val < 0.40)

# (bbox x0,y0,x1,y1, seed point) measured by eye from a gridded crop
eyes = {
    "left":  ((405, 560, 705, 815), (600, 690)),
    "right": ((775, 625, 995, 870), (862, 742)),
}
# Iris ellipses (cx, cy, rx, ry). The glossy pink reflection at the bottom of each
# iris is as saturated as fur, so the ellipse is unioned into the socket mask.
IRIS = {"left": (602, 690, 83, 105), "right": (865, 738, 75, 92)}
yy, xx = np.mgrid[0:H, 0:W]
mask = np.zeros((H, W, 3), np.float32)
info = {}
for ch, (name, ((x0, y0, x1, y1), (sx, sy))) in enumerate(eyes.items()):
    region = np.zeros((H, W), bool)
    region[y0:y1, x0:x1] = nonfur[y0:y1, x0:x1]
    region = ndi.binary_opening(region, iterations=2)
    lab, _ = ndi.label(region)
    m = lab == lab[sy, sx]
    cx, cy, rx, ry = IRIS[name]
    m |= ((xx - cx) / (rx - 2)) ** 2 + ((yy - cy) / (ry - 2)) ** 2 <= 1
    m = ndi.binary_fill_holes(m)
    m = ndi.binary_closing(m, iterations=6)
    m = ndi.binary_fill_holes(m)
    m = ndi.binary_opening(m, iterations=5)
    # pull the edge 3px inwards so the painted lash rim stays visible
    m = ndi.binary_erosion(m, iterations=3)
    soft = ndi.gaussian_filter(m.astype(np.float32), 1.6)
    mask[..., ch] = soft
    ys, xs = np.nonzero(m)
    info[name] = {"bbox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
                  "centroid": [float(xs.mean()), float(ys.mean())], "area": int(m.sum())}

Image.fromarray((mask * 255).astype(np.uint8)).save(f"{out}/eye-mask.png", optimize=True)
dbg = img.copy()
dbg[..., 1] = np.clip(dbg[..., 1] + mask[..., 0] * 0.5, 0, 1)
dbg[..., 2] = np.clip(dbg[..., 2] + mask[..., 1] * 0.5, 0, 1)
Image.fromarray((dbg * 255).astype(np.uint8)).crop((380, 540, 1010, 900)).save(f"{out}/eye-debug.png")
print(json.dumps(info, indent=1))
