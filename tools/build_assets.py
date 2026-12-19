"""Build web-ready assets for Meet Pixie from the original brand files.

Usage: python tools/build_assets.py <branding_dir>
Never modifies the originals; writes into public/assets/.
"""
import sys, subprocess, pathlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

here = pathlib.Path(__file__).resolve().parent
root = here.parent
brand = pathlib.Path(sys.argv[1]).resolve()
out = root / "public" / "assets"
out.mkdir(parents=True, exist_ok=True)

# 1. Character texture (lossy webp is ~10x smaller than the 2.3 MB master png)
pixie = Image.open(brand / "pixie.png").convert("RGB")
pixie.save(out / "pixie.webp", "WEBP", quality=90, method=6)

# 2. Eye masks: R = left socket, G = right socket, B = soft interior shading, A = dilated sockets
subprocess.run([sys.executable, str(here / "extract_eye_masks.py"), str(brand / "pixie.png"), str(out)], check=True)
(out / "eye-debug.png").unlink(missing_ok=True)
m = np.asarray(Image.open(out / "eye-mask.png").convert("RGB")).copy().astype(np.float32) / 255
union = np.maximum(m[..., 0], m[..., 1])
shade = ndi.gaussian_filter(ndi.distance_transform_edt(union > 0.5).astype(np.float32), 3)
shade = np.clip(shade / 38.0, 0, 1)
m[..., 2] = shade
# A = socket dilated by ~17px: lets closed eyelids cover the painted lash rim
dil = ndi.gaussian_filter(ndi.binary_dilation(union > 0.5, iterations=17).astype(np.float32), 3)
rgba = np.dstack([m, dil])
Image.fromarray((rgba * 255).astype(np.uint8)).save(out / "eye-mask.png", optimize=True)

# 3. Logo: crop the chrome "e", keep black background (composited with screen blend)
logo = Image.open(brand / "logo.png").convert("RGB")
e = logo.crop((250, 230, 1000, 980))
# un-premultiply against black so the glow becomes real transparency
a = np.asarray(e).astype(np.float32) / 255
alpha = np.clip(a.max(-1) * 1.15, 0, 1)
rgb = np.clip(a / np.maximum(alpha[..., None], 1e-3), 0, 1)
te = Image.fromarray((np.dstack([rgb, alpha]) * 255).astype(np.uint8))
te.resize((192, 192), Image.LANCZOS).save(out / "logo-e.webp", "WEBP", quality=90)
e.resize((64, 64), Image.LANCZOS).save(root / "public" / "favicon.png", optimize=True)
e.resize((180, 180), Image.LANCZOS).save(root / "public" / "apple-touch-icon.png", optimize=True)
for f in sorted(out.iterdir()):
    print(f.name, f.stat().st_size // 1024, "KB")
