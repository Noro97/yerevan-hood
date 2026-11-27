#!/usr/bin/env python3
"""Measure pickup / weapon / crate textures and store the results in the manifest.

    .venv/bin/python scripts/measure_items.py

For every entry it writes `content`: the object's length along its main axis (PCA of the
opaque pixels, so a diagonal bat measures its real length, not its bounding box), the
bottom edge and horizontal centre of the opaque pixels. src/data/items.js sizes items
from these numbers, so floor and in-hand sizes stay consistent whatever the texture framing.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "assets" / "textures" / "manifest.json"
PREFIXES = ("pickups/", "weapons/", "objects/crate")
ALPHA_MIN = 20


def measure_item(path, res=1):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    alpha = np.asarray(im)[..., 3] > ALPHA_MIN
    ys, xs = np.nonzero(alpha)
    pts = np.stack([xs, ys], axis=1).astype(float)
    centred = pts - pts.mean(axis=0)
    axis = np.linalg.eigh(np.cov(centred.T))[1][:, -1]
    proj = centred @ axis
    # Divide by `res` so logical content metrics always match PixiJS v8 tex.width / tex.height
    return {
        "width": round(w / res, 2) if (w % res) else w // res,
        "height": round(h / res, 2) if (h % res) else h // res,
        "content": {
            "length": round(float((proj.max() - proj.min() + 1) / res), 2),
            "bottom": round(float((ys.max() + 1) / res), 2) if res != 1 else int(ys.max() + 1),
            "centerX": round(float((xs.min() + xs.max() + 1) / (2 * res)), 2),
        },
    }


def measure_building(path):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    alpha = np.asarray(im)[..., 3] > ALPHA_MIN
    ys, xs = np.nonzero(alpha)
    left, right = int(xs.min()), int(xs.max()) + 1
    top, bottom = int(ys.min()), int(ys.max()) + 1
    facade_w = right - left
    # Anchor vertically to the main foundation line (>=75% of facade width solid) so front
    # doorsteps or sidewalk crates project forward onto the pavers instead of lifting the wall.
    row_cov = alpha.sum(axis=1) / max(1, facade_w)
    solid_rows = np.where(row_cov >= 0.75)[0]
    solid_bottom = int(solid_rows.max()) + 1 if len(solid_rows) else bottom
    return {
        "width": w,
        "height": h,
        "anchorX": round(left / w, 5),
        "anchorY": round(solid_bottom / h, 5),
        "facadeWidth": facade_w,
        "facadeHeight": solid_bottom - top,
        "solidBottom": solid_bottom,
    }


def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    for key, info in manifest.items():
        if key.startswith(PREFIXES) and not key.endswith("pickup_shadow"):
            res = info.get("res", 1)
            measured = measure_item(ROOT / info["png"], res=res)
            info["width"] = measured["width"]
            info["height"] = measured["height"]
            info["content"] = measured["content"]
            print(f"{key:22s} res={res} {info['width']}x{info['height']} {info['content']}")
        elif key.startswith("props/"):
            res = info.get("res", 1)
            im = Image.open(ROOT / info["png"])
            w, h = im.size
            info["width"] = round(w / res, 2) if (w % res) else w // res
            info["height"] = round(h / res, 2) if (h % res) else h // res
            print(f"{key:22s} res={res} {info['width']}x{info['height']}")
        elif key.startswith("buildings/"):
            metrics = measure_building(ROOT / info["png"])
            info.update(metrics)
            print(f"{key:22s} {metrics}")
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
