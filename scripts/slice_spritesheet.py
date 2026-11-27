#!/usr/bin/env python3
"""Slice grouped character sprite sheets into one packed RGBA atlas per character.

    .venv/bin/python scripts/slice_spritesheet.py <spec.json> [--preview out.png] [--no-manifest]

Invariants enforced:
  - Analytical magenta (#FF00FF) chroma-key + despill (exterior flood-fill + interior pure-magenta gaps)
  - ONE canonical uniform scale per character derived from standing `idle` height (140 body units)
    so prone/tucked frames (down, jump, airKick) never inflate
  - Spine-anchored ax (torso band center-of-mass) so punches/kicks snap forward instead of yanking
    the body backward; foot-anchored ay flush on y = 0
  - Physical cell dimensions divisible by RES (2) with >= 4px (2 logical px) transparent gutters
  - Logical-unit frame rectangles written to assets/textures/manifest.json for PixiJS v8 Texture({source, frame})
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "assets" / "textures" / "manifest.json"
OUT_DIR = ROOT / "assets" / "textures" / "sprites"

RES = 2
GUTTER_PX = 4          # 4 physical px = 2 logical px between cells (prevents UV bleed)
PAD_PX = 4             # 4 physical px padding around each cropped sprite
TARGET_BODY_UNITS = 140.0


def chroma_key_sprite(img_rgb):
    """Magenta (#FF00FF) chroma-key with interior gap cutout and analytical edge despill."""
    rgb = img_rgb.astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    score = np.minimum(r, b) - g

    # Exterior connected magenta + strong interior magenta gaps (e.g., between legs/arms)
    bg_ext_cand = score > 75.0
    lab, _ = ndimage.label(bg_ext_cand)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    ext_bg = np.isin(lab, border[border > 0])
    int_bg = score > 105.0
    hard_bg = ext_bg | int_bg

    near_bg = ndimage.binary_dilation(hard_bg, iterations=3)
    alpha = np.where(hard_bg, 0.0, np.where(near_bg, np.clip((115.0 - score) / 70.0, 0.0, 1.0), 1.0))

    # Analytical un-premultiply against (255, 0, 255) on semi-transparent boundary pixels
    edge = (alpha > 0.0) & (alpha < 0.995)
    a_safe = np.maximum(alpha, 0.24)
    out = rgb.copy()
    out[..., 0] = np.where(edge, np.clip((r - (1.0 - alpha) * 255.0) / a_safe, 0, 255), r)
    out[..., 1] = np.where(edge, np.clip(g / a_safe, 0, 255), g)
    out[..., 2] = np.where(edge, np.clip((b - (1.0 - alpha) * 255.0) / a_safe, 0, 255), b)

    # Despill residual magenta cast in a 2px collar around any transparent pixel
    collar = ndimage.binary_dilation(alpha < 0.96, iterations=2) & (alpha > 0.0)
    max_rb = out[..., 1] + 10.0
    mag_spill = collar & (out[..., 0] > max_rb) & (out[..., 2] > max_rb)
    excess = np.maximum(0.0, np.minimum(out[..., 0], out[..., 2]) - max_rb)
    out[..., 0] = np.where(mag_spill, np.maximum(0.0, out[..., 0] - excess * 0.55), out[..., 0])
    out[..., 2] = np.where(mag_spill, np.maximum(0.0, out[..., 2] - excess * 1.0), out[..., 2])
    # Also remove pink fringe on semi-transparent golden motion-smear edges (high R, lower G, boosted B)
    warm_smear = collar & (out[..., 0] > 160.0) & (out[..., 2] > out[..., 1] * 0.85)
    out[..., 2] = np.where(warm_smear, np.minimum(out[..., 2], out[..., 1] * 0.72), out[..., 2])

    rgba = np.dstack([out, alpha * 255.0]).clip(0, 255).astype(np.uint8)
    # Drop tiny stray dust specks (< 35 px)
    fg = rgba[..., 3] > 20
    flab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    if n > 0:
        areas = ndimage.sum(fg, flab, range(1, n + 1))
        keep = np.isin(flab, [i + 1 for i, ar in enumerate(areas) if ar >= 35])
        rgba[..., 3] = np.where(keep, rgba[..., 3], 0)
    return rgba


def split_bands(projection, count):
    """Find `count` band slices [(start, end), ...] along a 1D occupancy projection using valleys."""
    length = len(projection)
    if count == 1:
        return [(0, length)]
    cuts = [0]
    for i in range(1, count):
        ideal = int(round(i * length / count))
        search = max(12, int(length / (count * 3.2)))
        lo = max(cuts[-1] + 10, ideal - search)
        hi = min(length - 10, ideal + search)
        sub = projection[lo:hi]
        # Prefer exact zero-gap closest to ideal, else minimum occupancy
        zeros = np.where(sub == 0)[0]
        if len(zeros) > 0:
            best = lo + int(zeros[np.argmin(np.abs((lo + zeros) - ideal))])
        else:
            best = lo + int(np.argmin(sub))
        cuts.append(best)
    cuts.append(length)
    return [(cuts[i], cuts[i + 1]) for i in range(count)]


def extract_grid_cells(rgba, rows, cols):
    """Extract rows x cols cropped RGBA frames via 2D connected components (never clips extended punches/kicks)."""
    occ = rgba[..., 3] > 25
    row_proj = occ.sum(axis=1)
    row_bands = split_bands(row_proj, rows)
    cells = []
    for (ry0, ry1) in row_bands:
        band = rgba[ry0:ry1]
        mask = band[..., 3] > 20
        lab, n = ndimage.label(mask, structure=np.ones((3, 3)))

        # If narrow gaps caused 1-4px contact bridge(s) fusing two adjacent figures into one
        # oversized component, split ONLY the largest fused component(s) via erosion + geodesic
        # region growing constrained inside that component (never jumping across magenta gaps!).
        comp_masks = []
        if n > 0:
            raw_areas = ndimage.sum(mask, lab, range(1, n + 1))
            for i in np.argsort(raw_areas)[::-1]:
                if raw_areas[i] >= 35:
                    comp_masks.append(lab == (i + 1))

        # Keep splitting the largest component until we have at least `cols` substantial bodies
        min_body_area = mask.sum() / (cols * 5.0)
        bodies = [m for m in comp_masks if m.sum() >= min_body_area]
        minors = [m for m in comp_masks if m.sum() < min_body_area]

        while len(bodies) < cols and bodies:
            # Take the largest body (most likely a fused pair) and separate via minimal erosion
            bodies.sort(key=lambda m: int(m.sum()), reverse=True)
            big = bodies[0]
            split_done = False
            for it in range(1, 9):
                em = ndimage.binary_erosion(big, iterations=it)
                elab, en = ndimage.label(em, structure=np.ones((3, 3)))
                if en >= 2:
                    eareas = ndimage.sum(em, elab, range(1, en + 1))
                    big_seeds = [i + 1 for i in np.argsort(eareas)[::-1] if eareas[i] >= min_body_area * 0.25]
                    if len(big_seeds) >= 2:
                        # Geodesic dilation inside `big`: grow seeds strictly through foreground pixels
                        owner = np.zeros_like(elab)
                        for s_idx, sid in enumerate(big_seeds[:2], start=1):
                            owner[elab == sid] = s_idx
                        frontier = owner > 0
                        struct = np.ones((3, 3), dtype=bool)
                        while True:
                            unclaimed = big & (owner == 0)
                            if not unclaimed.any():
                                break
                            grew = False
                            for s_idx in (1, 2):
                                grown = ndimage.binary_dilation(owner == s_idx, structure=struct) & unclaimed
                                if grown.any():
                                    owner[grown] = s_idx
                                    unclaimed &= ~grown
                                    grew = True
                            if not grew:
                                break
                        # Any tiny disconnected remnants inside `big` go to nearest seed
                        rem = big & (owner == 0)
                        if rem.any():
                            d1 = ndimage.distance_transform_edt(owner != 1)
                            d2 = ndimage.distance_transform_edt(owner != 2)
                            owner[rem] = np.where(d1[rem] <= d2[rem], 1, 2)
                        bodies.pop(0)
                        bodies.append(owner == 1)
                        bodies.append(owner == 2)
                        split_done = True
                        break
            if not split_done:
                break

        if len(bodies) < cols:
            # Last-resort valley splitting only if figures deeply overlap
            col_proj = (band[..., 3] > 25).sum(axis=0)
            col_bands = split_bands(col_proj, cols)
            row_cells = []
            for (cx0, cx1) in col_bands:
                sub = band[:, cx0:cx1]
                sm = sub[..., 3] > 20
                ys, xs = np.where(sm)
                x0, x1 = int(xs.min()), int(xs.max()) + 1
                y0, y1 = int(ys.min()), int(ys.max()) + 1
                row_cells.append({"rgba": sub[y0:y1, x0:x1].copy(), "src_h": y1 - y0, "src_w": x1 - x0})
            cells.append(row_cells)
            continue

        # Keep the `cols` largest bodies; attach any remaining small fragments to nearest body
        bodies.sort(key=lambda m: int(m.sum()), reverse=True)
        minors.extend(bodies[cols:])
        bodies = bodies[:cols]

        body_masks = {i: b.copy() for i, b in enumerate(bodies)}
        body_centers = {}
        for i, cm in body_masks.items():
            ys, xs = np.where(cm)
            body_centers[i] = (float(np.median(xs)), float(np.median(ys)))

        if minors:
            dist_maps = {i: ndimage.distance_transform_edt(~body_masks[i]) for i in body_masks}
            for mm in minors:
                best_i = min(body_masks, key=lambda i: float(dist_maps[i][mm].min()))
                if float(dist_maps[best_i][mm].min()) < 45.0:
                    body_masks[best_i] |= mm

        # Sort the `cols` figures strictly left-to-right by median X
        ordered_ids = sorted(body_masks.keys(), key=lambda i: body_centers[i][0])
        row_cells = []
        for cid in ordered_ids:
            cm = body_masks[cid]
            # Include 1px AA halo around the component mask without grabbing neighbors
            cm_dil = ndimage.binary_dilation(cm, iterations=1)
            ys, xs = np.where(cm_dil & (band[..., 3] > 0))
            x0, x1 = int(xs.min()), int(xs.max()) + 1
            y0, y1 = int(ys.min()), int(ys.max()) + 1
            crop = band[y0:y1, x0:x1].copy()
            crop[..., 3] = np.where(cm_dil[y0:y1, x0:x1], crop[..., 3], 0)
            row_cells.append({
                "rgba": crop,
                "src_h": y1 - y0,
                "src_w": x1 - x0,
            })
        cells.append(row_cells)
    return cells


def estimate_torso_center_x(mask, mode="standing"):
    """Torso center-of-mass X in cropped cell pixels (keeps spine steady during punches/kicks)."""
    h, w = mask.shape
    if mode == "down":
        xs = np.where(mask)[1]
        return float(xs.mean()) if len(xs) else w * 0.5
    # Middle torso band (22%..56% from top) avoids extended kicks and wide stances
    y0, y1 = int(h * 0.22), max(int(h * 0.22) + 1, int(h * 0.56))
    band = mask[y0:y1]
    xs = np.where(band)[1]
    if len(xs) < 10:
        xs = np.where(mask)[1]
    # Use median X so a single outstretched punching arm doesn't pull the spine anchor forward!
    return float(np.median(xs))


def estimate_hand_socket(mask, ax_px, ay_px, scale_body_per_px, clip_name, frame_idx, phases):
    """Estimate weapon hand socket [dx, dy, rot] in body-local units (origin at feet ax, ay)."""
    h, w = mask.shape
    is_active = False
    if phases and "active" in phases:
        lo, hi = phases["active"]
        is_active = lo <= frame_idx <= hi

    if is_active and clip_name in ("punch", "hook", "blitz", "shoot", "throw"):
        # Leading front edge in upper torso / shoulder band (18%..48% from top)
        y0, y1 = int(h * 0.18), max(int(h * 0.18) + 1, int(h * 0.48))
        ys, xs = np.where(mask[y0:y1])
        if len(xs) > 0:
            lead_x = float(np.percentile(xs, 98))
            near = ys[xs >= lead_x - 6]
            lead_y = y0 + (float(np.median(near)) if len(near) else (y1 - y0) * 0.5)
            dx = round((lead_x - ax_px) * scale_body_per_px, 1)
            dy = round((lead_y - ay_px) * scale_body_per_px, 1)
            return [dx, dy, -1.55]

    # Guard / carry hand: slightly ahead of torso center, chest height (~62% up from feet)
    dx = round(14.0, 1)
    dy = round(-h * 0.62 * scale_body_per_px, 1)
    return [dx, dy, -0.15]


def pack_shelf(items, max_width=2048):
    """Shelf-pack (index, PIL.Image) into one compact RGBA atlas with transparent gutters."""
    # Sort tallest first for tight vertical packing
    order = sorted(range(len(items)), key=lambda i: -items[i].height)
    placements = [None] * len(items)
    x = GUTTER_PX
    y = GUTTER_PX
    row_h = 0
    used_w = 0

    for idx in order:
        im = items[idx]
        w, h = im.size
        if x + w + GUTTER_PX > max_width and x > GUTTER_PX:
            x = GUTTER_PX
            y += row_h + GUTTER_PX
            row_h = 0
        placements[idx] = (x, y)
        used_w = max(used_w, x + w + GUTTER_PX)
        row_h = max(row_h, h)
        x += w + GUTTER_PX

    used_h = y + row_h + GUTTER_PX
    # Round atlas dims to multiples of RES (even integers)
    atlas_w = used_w + (used_w % RES)
    atlas_h = used_h + (used_h % RES)
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for idx, im in enumerate(items):
        atlas.paste(im, placements[idx])
    return atlas, placements


def build_character_atlas(spec_path, update_manifest=True, preview_path=None):
    spec = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    char_name = spec["character"]
    target_units = float(spec.get("bodyUnits", TARGET_BODY_UNITS))
    res = int(spec.get("res", RES))

    # 1. Load and slice all source sheets
    sheet_cells = {}
    for sheet_id, scfg in spec["sheets"].items():
        img_path = Path(scfg["path"])
        if not img_path.is_absolute():
            img_path = ROOT / img_path
        raw = np.asarray(Image.open(img_path).convert("RGB"))
        rgba = chroma_key_sprite(raw)
        sheet_cells[sheet_id] = extract_grid_cells(rgba, scfg["rows"], scfg["cols"])

    # 2. Compute ONE canonical scale factor from standing `idle` frames
    idle_cfg = spec["clips"]["idle"]
    idle_heights = []
    for ref in idle_cfg["frames"]:
        c = sheet_cells[ref["sheet"]][ref["row"]][ref["col"]]
        idle_heights.append(c["src_h"])
    ref_h = float(np.median(idle_heights))
    units_per_px = target_units / ref_h
    print(f"[{char_name}] canonical idle height={ref_h:.1f}px -> units_per_px={units_per_px:.5f} (target {target_units}u, res={res})")

    # 3. Render every unique source cell uniformly at canonical scale (deduplicating reused frames!)
    packed_images = []
    cell_cache = {}  # (sheet, row, col, scale_key) -> (img_idx, cw, ch)
    frame_records = []  # (clip_name, frame_idx, img_idx, cw, ch, ax, ay, hand)

    for clip_name, ccfg in spec["clips"].items():
        anchor_mode = ccfg.get("anchorMode", "down" if clip_name in ("down", "dead") else "standing")
        phases = ccfg.get("phases")
        for idx, ref in enumerate(ccfg["frames"]):
            cell = sheet_cells[ref["sheet"]][ref["row"]][ref["col"]]
            sheet_mul = float(spec["sheets"][ref["sheet"]].get("scaleMul", 1.0))
            frame_mul = float(ref.get("scaleMul", 1.0))
            k_units = units_per_px * sheet_mul * frame_mul
            s_px = k_units * res

            rgba = cell["rgba"]
            sh, sw = rgba.shape[:2]
            cache_key = (ref["sheet"], ref["row"], ref["col"], round(s_px, 6))
            if cache_key in cell_cache:
                img_idx, cw, ch = cell_cache[cache_key]
            else:
                tw = max(res, round(sw * s_px))
                th = max(res, round(sh * s_px))
                # Make padded cell dimensions strictly divisible by `res`
                cw = tw + 2 * PAD_PX
                ch = th + 2 * PAD_PX
                cw += cw % res
                ch += ch % res

                im = Image.fromarray(rgba, "RGBA").convert("RGBa").resize((tw, th), Image.LANCZOS).convert("RGBA")
                cell_im = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
                cell_im.paste(im, (PAD_PX, PAD_PX))
                img_idx = len(packed_images)
                packed_images.append(cell_im)
                cell_cache[cache_key] = (img_idx, cw, ch)

            # Anchor in resized cell pixels
            mask = rgba[..., 3] > 20
            torso_x = estimate_torso_center_x(mask, mode=anchor_mode)
            ax_px = PAD_PX + torso_x * s_px
            ay_px = PAD_PX + sh * s_px  # exact bottom opaque row -> flush with y = 0
            if "axOffset" in ref:
                ax_px += float(ref["axOffset"]) * res
            if "ayOffset" in ref:
                ay_px += float(ref["ayOffset"]) * res

            ax = round(float(np.clip(ax_px / cw, 0.01, 0.99)), 4)
            ay = round(float(np.clip(ay_px / ch, 0.01, 0.99)), 4)

            baked_weapon = bool(ccfg.get("bakedWeapon", False))
            if "hand" in ref:
                hand = ref["hand"]
            elif baked_weapon or clip_name in ("dead", "roll", "down", "kdAir"):
                hand = None
            else:
                hand = estimate_hand_socket(mask, torso_x, float(sh), k_units, clip_name, idx, phases)

            tip = ref.get("tip")
            muzzle = ref.get("muzzle")
            frame_records.append((clip_name, idx, img_idx, cw, ch, ax, ay, hand, tip, muzzle))

    # 4. Pack all frames into one atlas PNG
    max_w = int(spec.get("maxWidth", 2048))
    atlas_im, placements = pack_shelf(packed_images, max_width=max_w)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_rel = spec.get("outPng", f"assets/textures/sprites/{char_name}.png")
    out_path = ROOT / out_rel
    out_path.parent.mkdir(parents=True, exist_ok=True)
    atlas_im.save(out_path, optimize=True)
    size_kb = out_path.stat().st_size / 1024
    print(f"[{char_name}] wrote {out_rel}: {atlas_im.size[0]}x{atlas_im.size[1]}px ({len(packed_images)} frames, {size_kb:.1f} KB)")

    # 5. Assemble logical-unit manifest entry
    clips_out = {}
    for clip_name, ccfg in spec["clips"].items():
        c_entry = {}
        if "fps" in ccfg:
            c_entry["fps"] = ccfg["fps"]
        if "loop" in ccfg:
            c_entry["loop"] = ccfg["loop"]
        if "phases" in ccfg:
            c_entry["phases"] = ccfg["phases"]
        if ccfg.get("bakedWeapon"):
            c_entry["bakedWeapon"] = True
        c_entry["frames"] = [None] * len(ccfg["frames"])
        clips_out[clip_name] = c_entry

    for (clip_name, idx, img_idx, cw, ch, ax, ay, hand, tip, muzzle) in frame_records:
        px, py = placements[img_idx]
        f_entry = {
            "x": px / res,
            "y": py / res,
            "w": cw / res,
            "h": ch / res,
            "ax": ax,
            "ay": ay,
        }
        if hand is not None:
            f_entry["hand"] = hand
        if tip is not None:
            f_entry["tip"] = tip
        if muzzle is not None:
            f_entry["muzzle"] = muzzle
        clips_out[clip_name]["frames"][idx] = f_entry

    manifest_entry = {
        "png": out_rel,
        "width": atlas_im.size[0] / res,
        "height": atlas_im.size[1] / res,
        "res": res,
        "anchorX": 0.5,
        "anchorY": 1.0,
        "clips": clips_out,
    }

    if update_manifest:
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        manifest[f"sprites/{char_name}"] = manifest_entry
        MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"[{char_name}] updated manifest.json -> sprites/{char_name}")

    if preview_path:
        # Render labeled alignment contact sheet on dusk background showing ground line & spine anchor
        cols_p = 6
        rows_p = math.ceil(len(frame_records) / cols_p)
        cell_w, cell_h = 260, 340
        sheet = Image.new("RGBA", (cols_p * cell_w, rows_p * cell_h), (44, 34, 58, 255))
        for k, (clip_name, idx, img_idx, cw, ch, ax, ay, hand, _tip, _muzzle) in enumerate(frame_records):
            r, c = divmod(k, cols_p)
            ox = c * cell_w + cell_w // 2
            oy = r * cell_h + cell_h - 32
            im = packed_images[img_idx]
            sheet.alpha_composite(im, (round(ox - ax * cw), round(oy - ay * ch)))
        sheet.save(preview_path)
        print(f"[{char_name}] preview written to {preview_path}")

    return manifest_entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec", help="Path to character sheet_spec.json")
    ap.add_argument("--no-manifest", action="store_true", help="Do not update assets/textures/manifest.json")
    ap.add_argument("--preview", help="Optional alignment preview PNG path")
    args = ap.parse_args()
    build_character_atlas(args.spec, update_manifest=not args.no_manifest, preview_path=args.preview)


if __name__ == "__main__":
    main()
