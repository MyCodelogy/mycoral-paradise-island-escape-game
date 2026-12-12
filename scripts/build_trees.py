import bpy
import bmesh
import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from mathutils import Vector, Matrix

OUT_DIR = "/workspace/assets/models"
TEX_DIR = "/tmp/mycoral_tree_tex"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


# =============================================================================
# 1. Procedural PBR Texture Generators (Coconut Palm Bark, Hardwood Bark, Broadleaf Sprig)
# =============================================================================

def _height_to_normal(height_map: np.ndarray, strength: float = 3.0, wrap_x: bool = True, wrap_y: bool = True) -> np.ndarray:
    """Convert a 2D float height map [0..1] to an RGB tangent-space normal map [0..255]."""
    h = height_map.astype(np.float32)
    if wrap_x:
        dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    else:
        dx = np.gradient(h, axis=1)
    if wrap_y:
        dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
    else:
        dy = np.gradient(h, axis=0)

    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(h)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= length
    ny /= length
    nz /= length

    rgb = np.stack([
        np.clip((nx * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    return rgb


def _periodic_value_noise(w: int, h: int, gx: int, gy: int, rng: np.random.Generator) -> np.ndarray:
    """True seamless periodic 2D value noise via bilinear-smoothstep interpolation of a random (gy, gx) grid."""
    grid = rng.uniform(0.0, 1.0, size=(gy, gx)).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    fx = (xx / float(w)) * gx
    fy = (yy / float(h)) * gy
    x0 = np.floor(fx).astype(np.int32) % gx
    y0 = np.floor(fy).astype(np.int32) % gy
    x1 = (x0 + 1) % gx
    y1 = (y0 + 1) % gy
    tx = fx - np.floor(fx)
    ty = fy - np.floor(fy)
    # Quintic smoothstep for organic, band-free interpolation
    sx = tx * tx * tx * (tx * (tx * 6.0 - 15.0) + 10.0)
    sy = ty * ty * ty * (ty * (ty * 6.0 - 15.0) + 10.0)

    c00 = grid[y0, x0]
    c10 = grid[y0, x1]
    c01 = grid[y1, x0]
    c11 = grid[y1, x1]
    nx0 = c00 * (1.0 - sx) + c10 * sx
    nx1 = c01 * (1.0 - sx) + c11 * sx
    return nx0 * (1.0 - sy) + nx1 * sy


def _tileable_fbm(w: int, h: int, freqs_x, freqs_y, weights, seed: int = 42) -> np.ndarray:
    """Organic multi-octave seamless periodic value-noise fbm (zero trig banding)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), dtype=np.float32)
    w_sum = 0.0
    for fx, fy, wt in zip(freqs_x, freqs_y, weights):
        gx = max(2, int(round(fx)))
        gy = max(2, int(round(fy)))
        out += wt * _periodic_value_noise(w, h, gx, gy, rng)
        w_sum += wt
    out = out / max(1e-5, w_sum)
    mn, mx = out.min(), out.max()
    return (out - mn) / max(1e-5, mx - mn)


def generate_palm_bark_textures():
    """Generate natural ringed, fibrous gray-brown coconut palm bark albedo, normal, and roughness maps."""
    w, h = 512, 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / float(w)         # 0..1 around trunk (seamless)
    v = 1.0 - (yy / float(h)) # 0 at root base, 1 at top crown

    # Organic, irregular ring wobble (not repetitive sine waves)
    ring_wobble = _tileable_fbm(w, h, [4, 9, 18], [8, 16, 32], [0.55, 0.30, 0.15], seed=88)
    wobble = (ring_wobble - 0.5) * 0.011

    # ~42 natural leaf-scar rings along trunk, slightly tighter near base & crown
    v_warped = v + wobble
    ring_phase = 42.0 * (v_warped + 0.04 * np.sin(v_warped * math.pi))
    frac = ring_phase - np.floor(ring_phase)

    # Asymmetric leaf-scar profile:
    # Sharp dark scar crevice + raised pale sun-bleached fibrous ridge + weathered internode
    scar_groove = np.exp(-((frac - 0.10) / 0.068) ** 2)
    scar_ridge = np.exp(-((frac - 0.25) / 0.10) ** 2)
    internode_slope = np.clip((frac - 0.22) / 0.78, 0.0, 1.0)

    # Per-ring intensity variation so every ring looks naturally unique
    ring_var = _tileable_fbm(w, h, [3, 7], [28, 56], [0.6, 0.4], seed=99)
    ring_height = 0.54 + (0.28 + 0.14 * ring_var) * scar_ridge - (0.38 + 0.18 * ring_var) * scar_groove - 0.14 * internode_slope

    # Organic vertical coconut-palm bark fibers (anisotropic periodic value noise)
    fibers_coarse = _tileable_fbm(w, h, [26, 54, 104], [4, 9, 18], [0.45, 0.35, 0.20], seed=101)
    fibers_fine = _tileable_fbm(w, h, [72, 144, 220], [10, 22, 44], [0.45, 0.35, 0.20], seed=202)
    mottle = _tileable_fbm(w, h, [5, 11, 22], [8, 18, 36], [0.50, 0.32, 0.18], seed=303)

    # Subtle irregular vertical bark fissures
    crack_field = _tileable_fbm(w, h, [32, 64], [5, 11], [0.6, 0.4], seed=404)
    cracks = np.clip((0.23 - crack_field) / 0.23, 0.0, 1.0) ** 2.4

    height_map = np.clip(
        ring_height * 0.58
        + fibers_coarse * 0.22
        + fibers_fine * 0.16
        - cracks * 0.24,
        0.0,
        1.0,
    )

    # Weathered coastal silvery gray-brown coconut bark palette (matching images__14_.jpg)
    c_crevice = np.array([0.28, 0.23, 0.19], dtype=np.float32)
    c_mid = np.array([0.52, 0.46, 0.40], dtype=np.float32)
    c_ridge = np.array([0.70, 0.65, 0.58], dtype=np.float32)
    c_root = np.array([0.32, 0.25, 0.18], dtype=np.float32)
    c_crown = np.array([0.44, 0.34, 0.24], dtype=np.float32)
    c_lichen = np.array([0.66, 0.67, 0.60], dtype=np.float32)

    t_base = np.clip((height_map - 0.14) / 0.74, 0.0, 1.0)
    albedo = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        low = c_crevice[c] * (1.0 - np.clip(t_base * 2.0, 0, 1)) + c_mid[c] * np.clip(t_base * 2.0, 0, 1)
        high = c_mid[c] * (1.0 - np.clip((t_base - 0.5) * 2.0, 0, 1)) + c_ridge[c] * np.clip((t_base - 0.5) * 2.0, 0, 1)
        albedo[:, :, c] = np.where(t_base < 0.5, low, high)

    albedo *= (1.0 - 0.32 * scar_groove[:, :, None])
    albedo += (0.065 * scar_ridge[:, :, None])
    albedo *= (0.88 + 0.24 * fibers_fine[:, :, None])
    albedo *= (1.0 - 0.26 * cracks[:, :, None])

    lichen_mask = np.clip((mottle - 0.64) / 0.30, 0.0, 1.0) * np.clip((v - 0.14) * 4.0, 0.0, 1.0) * np.clip((0.90 - v) * 4.0, 0.0, 1.0)
    albedo = albedo * (1.0 - 0.32 * lichen_mask[:, :, None]) + c_lichen[None, None, :] * (0.32 * lichen_mask[:, :, None])

    root_blend = np.clip((0.15 - v) / 0.15, 0.0, 1.0) ** 1.3
    crown_blend = np.clip((v - 0.89) / 0.11, 0.0, 1.0) ** 1.2
    albedo = albedo * (1.0 - 0.62 * root_blend[:, :, None]) + c_root[None, None, :] * (0.62 * root_blend[:, :, None])
    albedo = albedo * (1.0 - 0.50 * crown_blend[:, :, None]) + c_crown[None, None, :] * (0.50 * crown_blend[:, :, None])

    albedo_u8 = np.clip(albedo * 255.0, 0, 255).astype(np.uint8)
    albedo_path = os.path.join(TEX_DIR, "palm_bark_albedo.jpg")
    Image.fromarray(albedo_u8, mode="RGB").save(albedo_path, quality=90)

    normal_u8 = _height_to_normal(height_map, strength=5.8, wrap_x=True, wrap_y=False)
    normal_path = os.path.join(TEX_DIR, "palm_bark_normal.png")
    Image.fromarray(normal_u8, mode="RGB").save(normal_path)

    rough = np.clip(0.84 + 0.12 * scar_groove + 0.08 * cracks - 0.08 * scar_ridge + 0.05 * fibers_fine, 0.72, 0.98)
    rough_u8 = np.clip(rough * 255.0, 0, 255).astype(np.uint8)
    rough_path = os.path.join(TEX_DIR, "palm_bark_roughness.png")
    Image.fromarray(rough_u8, mode="L").save(rough_path)

    return albedo_path, normal_path, rough_path


def generate_broadleaf_bark_textures():
    """Generate furrowed dark gray-brown tropical hardwood bark albedo, normal, and roughness maps."""
    w, h = 512, 512
    furrows = _tileable_fbm(w, h, [14, 28, 56], [3, 6, 12], [0.55, 0.30, 0.15], seed=505)
    fine = _tileable_fbm(w, h, [36, 72], [10, 20], [0.6, 0.4], seed=606)
    moss = _tileable_fbm(w, h, [5, 10], [5, 10], [0.6, 0.4], seed=707)

    ridge = np.clip(np.sin(furrows * math.pi * 2.2) * 0.5 + 0.5, 0.0, 1.0)
    height_map = np.clip(ridge * 0.65 + fine * 0.35, 0.0, 1.0)

    c_dark = np.array([0.20, 0.16, 0.12], dtype=np.float32)
    c_mid = np.array([0.34, 0.28, 0.22], dtype=np.float32)
    c_light = np.array([0.48, 0.41, 0.34], dtype=np.float32)
    c_moss = np.array([0.25, 0.34, 0.18], dtype=np.float32)

    albedo = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        lo = c_dark[c] * (1.0 - np.clip(height_map * 2.0, 0, 1)) + c_mid[c] * np.clip(height_map * 2.0, 0, 1)
        hi = c_mid[c] * (1.0 - np.clip((height_map - 0.5) * 2.0, 0, 1)) + c_light[c] * np.clip((height_map - 0.5) * 2.0, 0, 1)
        albedo[:, :, c] = np.where(height_map < 0.5, lo, hi)

    moss_mask = np.clip((moss - 0.58) / 0.36, 0.0, 1.0) * (1.0 - height_map * 0.65)
    albedo = albedo * (1.0 - 0.40 * moss_mask[:, :, None]) + c_moss[None, None, :] * (0.40 * moss_mask[:, :, None])

    albedo_path = os.path.join(TEX_DIR, "broadleaf_bark_albedo.jpg")
    Image.fromarray(np.clip(albedo * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(albedo_path, quality=90)

    normal_path = os.path.join(TEX_DIR, "broadleaf_bark_normal.png")
    Image.fromarray(_height_to_normal(height_map, strength=5.0, wrap_x=True, wrap_y=True), mode="RGB").save(normal_path)

    rough = np.clip(0.82 + 0.14 * (1.0 - height_map), 0.72, 0.98)
    rough_path = os.path.join(TEX_DIR, "broadleaf_bark_roughness.png")
    Image.fromarray(np.clip(rough * 255.0, 0, 255).astype(np.uint8), mode="L").save(rough_path)

    return albedo_path, normal_path, rough_path


def _bleed_rgb_into_transparent(rgba: np.ndarray, iterations: int = 16) -> np.ndarray:
    """Dilate opaque RGB colors into transparent pixels so alpha-cutout mipmaps never show dark halos."""
    rgb = rgba[:, :, :3].astype(np.float32)
    alpha = rgba[:, :, 3]
    mask = alpha > 20

    for _ in range(iterations):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(alpha.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
            m_shift = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            r_shift = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            acc += r_shift * m_shift[:, :, None]
            cnt += m_shift.astype(np.float32)
        fill = (~mask) & (cnt > 0)
        if not np.any(fill):
            break
        rgb[fill] = acc[fill] / cnt[fill, None]
        mask = mask | fill

    out = rgba.copy()
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    return out


def generate_broadleaf_sprig_texture():
    """Generate a lush, dense 512x512 RGBA botanical cluster of ~165 small tropical leaves on branching twigs."""
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    height_img = Image.new("L", (size, size), 128)
    draw = ImageDraw.Draw(img)
    hdraw = ImageDraw.Draw(height_img)

    rng = random.Random(2027)

    # Sub-cluster centers arranged in a natural, organic broadleaf bouquet (with slight lacy air gaps)
    twig_root = (size * 0.50, size * 0.86)
    sub_clusters = [
        (size * 0.50, size * 0.52, 0.22), # Center core
        (size * 0.30, size * 0.44, 0.19), # Mid-left
        (size * 0.70, size * 0.42, 0.19), # Mid-right
        (size * 0.42, size * 0.25, 0.18), # Upper-left crown
        (size * 0.62, size * 0.26, 0.17), # Upper-right crown
        (size * 0.26, size * 0.64, 0.15), # Lower-left skirt
        (size * 0.74, size * 0.62, 0.15), # Lower-right skirt
    ]

    # Delicate dark-brown twigs connecting root to each sub-cluster (kept strictly inside leaf mass)
    for cx, cy, _ in sub_clusters:
        mid_x = (twig_root[0] + cx) * 0.5 + rng.uniform(-12, 12)
        mid_y = (twig_root[1] + cy) * 0.5 + rng.uniform(-10, 10)
        draw.line([twig_root, (mid_x, mid_y), (cx, cy)], fill=(60, 44, 28, 255), width=5)
        hdraw.line([twig_root, (mid_x, mid_y), (cx, cy)], fill=110, width=5)

    def draw_tropical_leaf(cx, cy, angle, length, width, col_dark, col_bright, col_vein, h_val):
        ca, sa = math.cos(angle), math.sin(angle)
        nx, ny = -sa, ca
        steps = 6
        left_pts = []
        right_pts = []
        spine_pts = []
        for s in range(steps + 1):
            t = s / steps
            env = math.sin(math.pow(t, 0.80) * math.pi)
            hw = width * 0.5 * env
            px = cx + ca * (length * t)
            py = cy + sa * (length * t)
            spine_pts.append((px, py))
            left_pts.append((px + nx * hw, py + ny * hw))
            right_pts.append((px - nx * hw, py - ny * hw))

        draw.polygon(spine_pts + list(reversed(left_pts)), fill=(*col_dark, 255))
        draw.polygon(spine_pts + list(reversed(right_pts)), fill=(*col_bright, 255))
        hdraw.polygon(left_pts + list(reversed(right_pts)), fill=max(40, min(235, int(h_val))))
        hdraw.line([spine_pts[0], spine_pts[-1]], fill=max(40, min(248, int(h_val + 20))), width=2)
        draw.line([spine_pts[0], spine_pts[-2]], fill=(*col_vein, 255), width=1)

    # 3 dense overlapping depth layers across the 7 sub-clusters (~175 small individual tropical leaves!)
    layers = [
        # (leaves_per_sub, rad_scale, len_r, wid_r, dark_rgb, bright_rgb, vein_rgb, h_base)
        (9,  0.88, (36, 56), (19, 30), (18, 76, 26),  (30, 104, 34), (48, 128, 42), 108),
        (10, 0.96, (32, 52), (17, 27), (38, 122, 32), (62, 156, 38), (96, 186, 52), 148),
        (7,  0.82, (28, 46), (15, 24), (82, 168, 38), (132, 208, 48), (170, 232, 82), 188),
    ]

    for layer_idx, (per_sub, r_sc, len_r, wid_r, c_d, c_b, c_v, h_base) in enumerate(layers):
        for sc_idx, (scx, scy, sc_rad_frac) in enumerate(sub_clusters):
            sc_rad = size * sc_rad_frac * r_sc
            for i in range(per_sub):
                ang = (i / per_sub) * 2.0 * math.pi + rng.uniform(-0.35, 0.35) + layer_idx * 0.5 + sc_idx * 0.7
                r = sc_rad * (rng.random() ** 0.65)
                lx = scx + math.cos(ang) * r
                ly = scy + math.sin(ang) * r
                lx = max(size * 0.11, min(size * 0.89, lx))
                ly = max(size * 0.11, min(size * 0.89, ly))

                # Leaf points naturally outward from its sub-cluster center
                out_ang = math.atan2(ly - scy, lx - scx) + rng.uniform(-0.55, 0.55)
                l_len = rng.uniform(*len_r)
                l_wid = rng.uniform(*wid_r)

                jitter = rng.uniform(0.86, 1.15)
                cd = tuple(max(0, min(255, int(c * jitter))) for c in c_d)
                cb = tuple(max(0, min(255, int(c * jitter))) for c in c_b)
                cv = tuple(max(0, min(255, int(c * jitter))) for c in c_v)

                draw_tropical_leaf(lx, ly, out_ang, l_len, l_wid, cd, cb, cv, h_base + rng.randint(-16, 16))

    rgba = np.array(img)
    rgba = _bleed_rgb_into_transparent(rgba, iterations=18)

    albedo_path = os.path.join(TEX_DIR, "broadleaf_cluster.png")
    Image.fromarray(rgba, mode="RGBA").save(albedo_path)

    h_arr = np.array(height_img.filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.float32) / 255.0
    normal_u8 = _height_to_normal(h_arr, strength=4.2, wrap_x=False, wrap_y=False)
    normal_path = os.path.join(TEX_DIR, "broadleaf_cluster_normal.png")
    Image.fromarray(normal_u8, mode="RGB").save(normal_path)

    return albedo_path, normal_path


# =============================================================================
# 2. Blender Material & Geometry Helpers
# =============================================================================

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_lin(hex_str):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b)


def lerp_col(a, b, t):
    t = max(0.0, min(1.0, t))
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def make_mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, double_sided=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_vcol_mat(name, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, double_sided=False, attr_name="Col"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        vcol_node = nt.nodes.new("ShaderNodeVertexColor")
        vcol_node.layer_name = attr_name
        nt.links.new(vcol_node.outputs["Color"], bsdf.inputs["Base Color"])
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_pbr_tex_mat(name, albedo_path, normal_path=None, rough_path=None, roughness=0.88, normal_strength=1.0, double_sided=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_albedo = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(albedo_path, check_existing=True)
    img_a.colorspace_settings.name = 'sRGB'
    tex_albedo.image = img_a
    nt.links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])

    if normal_path:
        tex_nrm = nt.nodes.new("ShaderNodeTexImage")
        img_n = bpy.data.images.load(normal_path, check_existing=True)
        img_n.colorspace_settings.name = 'Non-Color'
        tex_nrm.image = img_n
        nrm_map = nt.nodes.new("ShaderNodeNormalMap")
        nrm_map.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_nrm.outputs["Color"], nrm_map.inputs["Color"])
        nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    if rough_path:
        tex_rgh = nt.nodes.new("ShaderNodeTexImage")
        img_r = bpy.data.images.load(rough_path, check_existing=True)
        img_r.colorspace_settings.name = 'Non-Color'
        tex_rgh.image = img_r
        nt.links.new(tex_rgh.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = roughness

    return mat


def make_broadleaf_foliage_mat(name, albedo_path, normal_path=None, attr_name="Col"):
    """Alpha-tested (MASK) double-sided botanical leaf cluster material multiplied by vertex color."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    # Blender 4.3 glTF exporter uses blend_method='CLIP' or alpha clip node for alphaMode=MASK
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'CLIP'
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.42
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = 'DITHERED'

    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.56
    bsdf.inputs["Metallic"].default_value = 0.0

    tex_albedo = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(albedo_path, check_existing=True)
    img_a.colorspace_settings.name = 'sRGB'
    tex_albedo.image = img_a

    vcol_node = nt.nodes.new("ShaderNodeVertexColor")
    vcol_node.layer_name = attr_name

    mix_node = nt.nodes.new("ShaderNodeMix")
    mix_node.data_type = 'RGBA'
    mix_node.blend_type = 'MULTIPLY'
    mix_node.inputs["Factor"].default_value = 1.0
    nt.links.new(tex_albedo.outputs["Color"], mix_node.inputs[6])  # A
    nt.links.new(vcol_node.outputs["Color"], mix_node.inputs[7])   # B
    nt.links.new(mix_node.outputs[2], bsdf.inputs["Base Color"])

    # Alpha cutoff via Math GREATER_THAN so glTF exporter reliably writes alphaMode="MASK", alphaCutoff=0.42
    math_gt = nt.nodes.new("ShaderNodeMath")
    math_gt.operation = 'GREATER_THAN'
    math_gt.inputs[1].default_value = 0.42
    nt.links.new(tex_albedo.outputs["Alpha"], math_gt.inputs[0])
    nt.links.new(math_gt.outputs["Value"], bsdf.inputs["Alpha"])

    if normal_path:
        tex_nrm = nt.nodes.new("ShaderNodeTexImage")
        img_n = bpy.data.images.load(normal_path, check_existing=True)
        img_n.colorspace_settings.name = 'Non-Color'
        tex_nrm.image = img_n
        nrm_map = nt.nodes.new("ShaderNodeNormalMap")
        nrm_map.inputs["Strength"].default_value = 0.75
        nt.links.new(tex_nrm.outputs["Color"], nrm_map.inputs["Color"])
        nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    # Subtle sunlit chlorophyll bounce so underside isn't pitch black
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_lin("#123d14"), 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.06

    return mat


def _ensure_vcol_layer(bm, name="Col"):
    layer = bm.loops.layers.color.get(name)
    if layer is None:
        layer = bm.loops.layers.color.new(name)
    return layer


def _set_face_vcols(col_layer, face, vert_cols, fallback):
    for loop in face.loops:
        c = vert_cols.get(loop.vert, fallback)
        loop[col_layer] = (c[0], c[1], c[2], 1.0)


def uv_project_missing_only():
    """Only smart-project meshes that do NOT already have a custom UV map."""
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH' and len(obj.data.uv_layers) == 0:
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
            bpy.ops.object.mode_set(mode='OBJECT')
            obj.select_set(False)


def ground_scene_to_zero():
    bpy.context.view_layer.update()
    min_z = float('inf')
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for obj in meshes:
        for v in obj.data.vertices:
            w = obj.matrix_world @ v.co
            if w.z < min_z:
                min_z = w.z
    if min_z != float('inf') and abs(min_z) > 1e-4:
        for obj in meshes:
            obj.location.z -= min_z
        bpy.context.view_layer.update()


def export_glb(filename):
    uv_project_missing_only()
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_lights=False,
        export_apply=True,
        export_vertex_color='ACTIVE',
        export_image_format='AUTO',
        export_image_quality=85,
    )
    print(f"Exported {path}")


def _join_objects(objs, new_name):
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = new_name
    joined.select_set(False)
    return joined


# Shared sun-drenched tropical foliage palette
FOLIAGE_SHADOW_DEEP = hex_lin("#063b1b")
FOLIAGE_SHADOW = hex_lin("#0b5723")
FOLIAGE_EMERALD = hex_lin("#158f32")
FOLIAGE_EMERALD_BRIGHT = hex_lin("#24b535")
FOLIAGE_TROPICAL = hex_lin("#4fd428")
FOLIAGE_LIME = hex_lin("#94eb23")
FOLIAGE_HIGHLIGHT = hex_lin("#c7fc35")


# =============================================================================
# 3. Coconut Palm Trees (Textured Ringed Bark + Root Base + Coastal Lean)
# =============================================================================

def _bezier3(p0, p1, p2, p3, t):
    u = 1.0 - t
    return p0 * (u * u * u) + p1 * (3.0 * u * u * t) + p2 * (3.0 * u * t * t) + p3 * (t * t * t)


def _add_textured_palm_trunk_and_roots(name, p0, p1, p2, p3, r_start, r_end, mat, rings=42, segs=14, seed=0.0):
    """Build a ringed, fibrous coconut palm trunk with clean cylindrical UVs and subtle grounded root spurs."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 1. Main ringed curved trunk with clean cylindrical UVs (seam duplicated via segs+1)
    prev_ring = None
    for i in range(rings + 1):
        t = i / rings
        pos = _bezier3(p0, p1, p2, p3, t)
        t_next = min(1.0, t + 0.015)
        t_prev = max(0.0, t - 0.015)
        tang = (_bezier3(p0, p1, p2, p3, t_next) - _bezier3(p0, p1, p2, p3, t_prev)).normalized()
        ref = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
        side_a = tang.cross(ref).normalized()
        side_b = tang.cross(side_a).normalized()

        # Subtle root bole flare at base + slender coconut taper + stepped leaf-scar ring ledges
        bole_flare = 0.52 * math.exp(-t * 11.0)
        base_r = r_start * ((1.0 - t) ** 0.78) + r_end * (t ** 0.78)
        # Stepped asymmetric ring ridge matching the 38-ring bark texture
        ring_wave = math.sin(t * 38.0 * 2.0 * math.pi)
        ring_ridge = 1.0 + 0.045 * ring_wave

        ring_verts = []
        for s in range(segs + 1):
            u_frac = s / segs
            ang = u_frac * 2.0 * math.pi
            # Subtle organic trunk irregularity + fluted root bole near base
            flute = 1.0 + 0.12 * math.exp(-t * 10.0) * math.cos(ang * 5.0 + seed)
            rad = base_r * (1.0 + bole_flare) * ring_ridge * flute
            offset = (side_a * math.cos(ang) + side_b * math.sin(ang)) * rad
            v = bm.verts.new(pos + offset)
            ring_verts.append((v, u_frac * 1.0, t))

        if prev_ring is not None:
            for s in range(segs):
                v00, u00, tv0 = prev_ring[s]
                v01, u01, _ = prev_ring[s + 1]
                v11, u11, tv1 = ring_verts[s + 1]
                v10, u10, _ = ring_verts[s]
                f = bm.faces.new((v00, v01, v11, v10))
                f.smooth = True
                uvs = [(u00, tv0), (u01, tv0), (u11, tv1), (u10, tv1)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv
        prev_ring = ring_verts

    # 2. Subtle fibrous root base collar & short hugging root spurs (radius <= 0.56m so walking paths stay clear)
    num_roots = 7
    for ri in range(num_roots):
        ang = (ri / num_roots) * 2.0 * math.pi + seed * 0.7 + math.sin(ri * 2.3) * 0.18
        dx, dy = math.cos(ang), math.sin(ang)
        r_reach = 0.48 + (ri % 3) * 0.045
        r_top_z = 0.54 + (ri % 2) * 0.14
        pts = [
            Vector((dx * 0.14, dy * 0.14, r_top_z)),
            Vector((dx * (r_reach * 0.62), dy * (r_reach * 0.62), r_top_z * 0.42)),
            Vector((dx * r_reach, dy * r_reach, 0.04)),
            Vector((dx * (r_reach + 0.04), dy * (r_reach + 0.04), 0.0)),
        ]
        rads = [0.095, 0.082, 0.055, 0.025]
        r_segs = 6
        prev_rr = None
        for pi, (pt, rad) in enumerate(zip(pts, rads)):
            vt = pi / (len(pts) - 1)
            tang = (pts[min(len(pts) - 1, pi + 1)] - pts[max(0, pi - 1)]).normalized()
            ref = Vector((0, 0, 1)) if abs(tang.z) < 0.9 else Vector((1, 0, 0))
            sa = tang.cross(ref).normalized()
            sb = tang.cross(sa).normalized()
            cur_rr = []
            for s in range(r_segs + 1):
                uf = s / r_segs
                a = uf * 2.0 * math.pi
                # Slightly flattened against sand
                off = sa * math.cos(a) * rad + sb * math.sin(a) * (rad * 0.85)
                vv = bm.verts.new(pt + off)
                # Map UVs onto the darker fibrous root-bole bottom 14% of palm bark texture
                cur_rr.append((vv, uf, 0.12 * (1.0 - vt)))
            if prev_rr is not None:
                for s in range(r_segs):
                    a0, au0, av0 = prev_rr[s]
                    a1, au1, _ = prev_rr[s + 1]
                    b1, bu1, bv1 = cur_rr[s + 1]
                    b0, bu0, _ = cur_rr[s]
                    f = bm.faces.new((a0, a1, b1, b0))
                    f.smooth = True
                    for loop, uv in zip(f.loops, [(au0, av0), (au1, av0), (bu1, bv1), (bu0, bv1)]):
                        loop[uv_layer].uv = uv
            prev_rr = cur_rr

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def _add_feathery_frond(bm, col_layer, origin, angle, length, arch_height, droop, twist_seed, stem_mat_idx, leaf_mat_idx, tier_sun=0.5):
    dx, dy = math.cos(angle), math.sin(angle)
    fwd = Vector((dx, dy, 0.0))
    side_horiz = Vector((-dy, dx, 0.0))

    vert_cols = {}
    spine_steps = 13
    spine_pts = []
    for i in range(spine_steps + 1):
        t = i / spine_steps
        lateral = math.sin(t * math.pi + twist_seed) * 0.14 * length * 0.12
        z_off = arch_height * math.sin(t * math.pi * 0.68) - droop * (t ** 2.05)
        pt = origin + fwd * (length * t) + side_horiz * lateral + Vector((0, 0, z_off))
        spine_pts.append(pt)

    prev_ring = None
    for i, pt in enumerate(spine_pts):
        t = i / spine_steps
        tang = (spine_pts[min(spine_steps, i + 1)] - spine_pts[max(0, i - 1)]).normalized()
        s_vec = tang.cross(Vector((0, 0, 1)))
        if s_vec.length < 1e-4:
            s_vec = side_horiz
        else:
            s_vec.normalize()
        u_vec = s_vec.cross(tang).normalized()
        r = 0.048 * (1.0 - 0.82 * t)
        v0 = bm.verts.new(pt + u_vec * r)
        v1 = bm.verts.new(pt - s_vec * r * 0.9 - u_vec * r * 0.6)
        v2 = bm.verts.new(pt + s_vec * r * 0.9 - u_vec * r * 0.6)
        stem_col = lerp_col(FOLIAGE_SHADOW, lerp_col(FOLIAGE_EMERALD_BRIGHT, FOLIAGE_LIME, tier_sun * 0.7), t)
        vert_cols[v0] = stem_col
        vert_cols[v1] = lerp_col(FOLIAGE_SHADOW_DEEP, stem_col, 0.7)
        vert_cols[v2] = lerp_col(FOLIAGE_SHADOW_DEEP, stem_col, 0.7)
        ring = (v0, v1, v2)
        if prev_ring is not None:
            for k in range(3):
                kn = (k + 1) % 3
                f = bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
                f.material_index = stem_mat_idx
                _set_face_vcols(col_layer, f, vert_cols, stem_col)
        prev_ring = ring

    num_pairs = 18
    for p_idx in range(num_pairs):
        u_t = 0.13 + (p_idx / (num_pairs - 1)) * 0.84
        f_idx = u_t * spine_steps
        i0 = min(spine_steps - 1, int(f_idx))
        frac = f_idx - i0
        base_pt = spine_pts[i0].lerp(spine_pts[i0 + 1], frac)
        tang = (spine_pts[i0 + 1] - spine_pts[i0]).normalized()
        perp = tang.cross(Vector((0, 0, 1)))
        if perp.length < 1e-4:
            perp = side_horiz
        else:
            perp.normalize()

        env = math.sin(math.pow((u_t - 0.08) / 0.94, 0.78) * math.pi)
        leaf_len = (0.28 + 0.68 * max(0.0, env)) * (length / 3.4)
        leaf_w_max = 0.044 + 0.022 * max(0.0, env)
        leaf_droop = (0.22 + 0.34 * u_t) * (leaf_len / 0.85)

        arch_sun = max(0.0, 1.0 - abs(u_t - 0.52) * 1.4)
        base_tone = lerp_col(FOLIAGE_SHADOW, FOLIAGE_EMERALD_BRIGHT, min(1.0, u_t * 1.35 + tier_sun * 0.45))
        mid_tone = lerp_col(FOLIAGE_EMERALD_BRIGHT, FOLIAGE_TROPICAL, min(1.0, tier_sun * 0.70 + arch_sun * 0.50))
        tip_tone = lerp_col(FOLIAGE_TROPICAL, FOLIAGE_HIGHLIGHT, min(1.0, tier_sun * 0.80 + u_t * 0.35))

        for side_sign in (-1.0, 1.0):
            jitter = math.sin(p_idx * 2.7 + side_sign * 1.4 + twist_seed) * 0.10
            l_dir = (
                perp * (side_sign * 0.82)
                + tang * (0.56 + jitter * 0.25)
                + Vector((0, 0, 0.14 - 0.22 * u_t + jitter * 0.18))
            ).normalized()
            w_dir = l_dir.cross(Vector((0, 0, 1)))
            if w_dir.length < 1e-4:
                w_dir = tang
            else:
                w_dir.normalize()

            s_params = [
                (0.0, 0.016, 0.0),
                (0.32, leaf_w_max, 0.015),
                (0.68, leaf_w_max * 0.64, -leaf_droop * 0.42),
            ]
            rows = []
            for st_u, hw, z_cur in s_params:
                cp = base_pt + l_dir * (leaf_len * st_u) + Vector((0, 0, z_cur - leaf_droop * 0.55 * st_u * st_u))
                v_l = bm.verts.new(cp - w_dir * hw + Vector((0, 0, -hw * 0.22)))
                v_c = bm.verts.new(cp + Vector((0, 0, hw * 0.18)))
                v_r = bm.verts.new(cp + w_dir * hw + Vector((0, 0, -hw * 0.22)))
                c_ridge = lerp_col(base_tone, mid_tone, st_u)
                c_edge = lerp_col(FOLIAGE_SHADOW, c_ridge, 0.88)
                vert_cols[v_l] = c_edge
                vert_cols[v_c] = lerp_col(c_ridge, tip_tone, 0.30)
                vert_cols[v_r] = c_edge
                rows.append((v_l, v_c, v_r))

            tip_pt = base_pt + l_dir * leaf_len + Vector((0, 0, -leaf_droop))
            v_tip = bm.verts.new(tip_pt)
            vert_cols[v_tip] = tip_tone

            for r_i in range(len(rows) - 1):
                a_l, a_c, a_r = rows[r_i]
                b_l, b_c, b_r = rows[r_i + 1]
                f1 = bm.faces.new((a_l, a_c, b_c, b_l))
                f2 = bm.faces.new((a_c, a_r, b_r, b_c))
                f1.material_index = leaf_mat_idx
                f2.material_index = leaf_mat_idx
                _set_face_vcols(col_layer, f1, vert_cols, mid_tone)
                _set_face_vcols(col_layer, f2, vert_cols, mid_tone)

            last_l, last_c, last_r = rows[-1]
            ft1 = bm.faces.new((last_l, last_c, v_tip))
            ft2 = bm.faces.new((last_c, last_r, v_tip))
            ft1.material_index = leaf_mat_idx
            ft2.material_index = leaf_mat_idx
            _set_face_vcols(col_layer, ft1, vert_cols, tip_tone)
            _set_face_vcols(col_layer, ft2, vert_cols, tip_tone)


def build_coconut_palm(filename, height, lean_x, lean_y, seed_off, palm_tex):
    reset_scene()
    albedo_p, normal_p, rough_p = palm_tex
    m_trunk = make_pbr_tex_mat("PalmTrunk", albedo_p, normal_p, rough_p, roughness=0.90, normal_strength=1.15)
    m_heart = make_mat("PalmHeart", hex_lin("#0e6322"), roughness=0.58)
    m_stem = make_vcol_mat("PalmRachis", roughness=0.52, emission=hex_lin("#124d16"), emission_strength=0.08, double_sided=True)
    m_frond_bright = make_vcol_mat("PalmFrondBright", roughness=0.44, emission=hex_lin("#2e8f14"), emission_strength=0.14, double_sided=True)
    m_frond_rich = make_vcol_mat("PalmFrondRich", roughness=0.50, emission=hex_lin("#115c1a"), emission_strength=0.10, double_sided=True)
    m_nut_green = make_mat("CoconutGreen", hex_lin("#279c24"), roughness=0.48)
    m_nut_brown = make_mat("CoconutBrown", (0.34, 0.21, 0.10), roughness=0.68)

    # Graceful coastal S-curve leaning outward then lifting slightly at the crown
    p0 = Vector((0.0, 0.0, 0.0))
    p1 = Vector((lean_x * 0.34, lean_y * 0.28, height * 0.30))
    p2 = Vector((lean_x * 0.82, lean_y * 0.78, height * 0.66))
    p3 = Vector((lean_x, lean_y, height))
    _add_textured_palm_trunk_and_roots("Trunk", p0, p1, p2, p3, 0.31, 0.13, m_trunk, rings=42, segs=14, seed=seed_off)

    top = p3

    # Green crown heart
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.17, depth=0.38, location=(top.x, top.y, top.z + 0.05))
    heart = bpy.context.active_object
    heart.name = "PalmHeart"
    heart.data.materials.append(m_heart)

    # Coconut cluster tucked beneath the crown
    nut_objs = []
    for ci in range(5):
        ang = ci * (2.0 * math.pi / 5.0) + seed_off
        r_off = 0.24 if ci % 2 == 0 else 0.20
        z_off = -0.18 - (ci % 2) * 0.10
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=10,
            ring_count=8,
            radius=0.15,
            location=(top.x + math.cos(ang) * r_off, top.y + math.sin(ang) * r_off, top.z + z_off),
        )
        nut = bpy.context.active_object
        nut.scale = (0.95, 0.95, 1.22)
        nut.data.materials.append(m_nut_green if ci % 2 == 0 else m_nut_brown)
        nut_objs.append(nut)
    _join_objects(nut_objs, "CoconutCluster")

    # Build feathery arching fronds centered at local origin, placed at `top` (clean pivot!)
    bm = bmesh.new()
    col_layer = _ensure_vcol_layer(bm)
    tiers = [
        (4, 0.35 + seed_off, 2.65, 1.35, 1.05, 0.14, 1, 1.0),
        (5, 0.0 + seed_off, 3.45, 1.10, 1.65, 0.04, 1, 0.62),
        (5, 0.32 + seed_off, 3.65, 0.72, 2.25, -0.05, 2, 0.22),
    ]
    for count, ang_off, flen, farch, fdroop, fz, mat_idx, tier_sun in tiers:
        for i in range(count):
            ang = ang_off + (i / count) * 2.0 * math.pi + math.sin(i * 3.1 + seed_off) * 0.12
            _add_feathery_frond(
                bm,
                col_layer,
                Vector((0, 0, fz)),
                ang,
                flen * (0.94 + 0.12 * math.sin(i * 2.1)),
                farch,
                fdroop,
                i * 1.3 + seed_off,
                0,
                mat_idx,
                tier_sun=tier_sun,
            )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    frond_mesh = bpy.data.meshes.new("PalmCrown")
    bm.to_mesh(frond_mesh)
    bm.free()
    frond_obj = bpy.data.objects.new("PalmCrown", frond_mesh)
    frond_obj.location = top
    bpy.context.collection.objects.link(frond_obj)
    frond_obj.data.materials.append(m_stem)
    frond_obj.data.materials.append(m_frond_bright)
    frond_obj.data.materials.append(m_frond_rich)

    ground_scene_to_zero()
    export_glb(filename)


# =============================================================================
# 4. Natural Broadleaf Jungle & Beach Trees (Visible Branch Forks + Leaf Clusters)
# =============================================================================

def _add_uv_branch_tube(bm, uv_layer, points, radii, segs=8, uv_v_scale=0.65):
    """Add a smooth tapered bark branch with clean cylindrical UVs directly into a bmesh."""
    prev_ring = None
    cum_len = 0.0
    for i, (pt_raw, rad) in enumerate(zip(points, radii)):
        pt = Vector(pt_raw)
        if i > 0:
            cum_len += (pt - Vector(points[i - 1])).length
        p_prev = Vector(points[max(0, i - 1)])
        p_next = Vector(points[min(len(points) - 1, i + 1)])
        tang = (p_next - p_prev)
        if tang.length < 1e-5:
            tang = Vector((0, 0, 1))
        else:
            tang.normalize()
        ref = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
        sa = tang.cross(ref).normalized()
        sb = tang.cross(sa).normalized()

        ring = []
        for s in range(segs + 1):
            uf = s / segs
            ang = uf * 2.0 * math.pi
            off = (sa * math.cos(ang) + sb * math.sin(ang)) * rad
            v = bm.verts.new(pt + off)
            ring.append((v, uf, cum_len * uv_v_scale))
        if prev_ring is not None:
            for s in range(segs):
                a0, au0, av0 = prev_ring[s]
                a1, au1, _ = prev_ring[s + 1]
                b1, bu1, bv1 = ring[s + 1]
                b0, bu0, _ = ring[s]
                f = bm.faces.new((a0, a1, b1, b0))
                f.smooth = True
                for loop, uv in zip(f.loops, [(au0, av0), (au1, av0), (bu1, bv1), (bu0, bv1)]):
                    loop[uv_layer].uv = uv
        prev_ring = ring


def _add_curved_leaf_sprig(bm, uv_layer, col_layer, center, dir_out, up_hint, size_w, size_h, bend, col_base, col_tip):
    """Add a 2x2 gently domed/bent 3D leaf-cluster sprig card with UVs and sunlit-to-shaded vertex colors."""
    fwd = dir_out.normalized()
    side = fwd.cross(up_hint)
    if side.length < 1e-4:
        side = fwd.cross(Vector((1, 0, 0)))
    side.normalize()
    up = side.cross(fwd).normalized()

    # 3x3 grid -> 4 quads with gentle 3D dome curvature so sprigs look lush from every angle
    grid = []
    vert_cols = {}
    for iy in range(3):
        v_coord = iy / 2.0  # 0 (bottom) to 1 (top)
        row = []
        for ix in range(3):
            u_coord = ix / 2.0  # 0 (left) to 1 (right)
            su = (u_coord - 0.5) * 2.0  # -1..1
            sv = (v_coord - 0.5) * 2.0  # -1..1
            dome = (1.0 - 0.5 * (su * su + sv * sv)) * bend
            pos = (
                center
                + side * (su * size_w * 0.5)
                + up * (sv * size_h * 0.5)
                + fwd * dome
            )
            vert = bm.verts.new(pos)
            # Slight vertical sunlit gradient across each sprig
            c = lerp_col(col_base, col_tip, 0.25 + 0.75 * v_coord)
            vert_cols[vert] = c
            row.append((vert, u_coord, v_coord))
        grid.append(row)

    for iy in range(2):
        for ix in range(2):
            v00, u00, tv00 = grid[iy][ix]
            v10, u10, tv10 = grid[iy][ix + 1]
            v11, u11, tv11 = grid[iy + 1][ix + 1]
            v01, u01, tv01 = grid[iy + 1][ix]
            f = bm.faces.new((v00, v10, v11, v01))
            f.smooth = True
            for loop, uv in zip(f.loops, [(u00, tv00), (u10, tv10), (u11, tv11), (u01, tv01)]):
                loop[uv_layer].uv = uv
            _set_face_vcols(col_layer, f, vert_cols, col_tip)


def _add_leaf_subcrown(bm, uv_layer, col_layer, center, rx, ry, rz, sprig_count, rng, tier_sun=0.5):
    """Populate an airy, layered cluster of smaller 3D leaf sprigs around a branch fork tip."""
    # Vertex-color tint multiplies the green sprig texture:
    # Keep values bright (0.55..1.18) so foliage stays lush, sun-drenched, and never muddy!
    c_shadow = (0.48, 0.62, 0.45)
    c_mid = (0.78, 0.90, 0.72)
    c_sun = (1.00, 1.05, 0.84)

    for i in range(sprig_count):
        # Golden-angle distribution around flattened organic shell with natural gaps
        phi = math.acos(1.0 - 2.0 * ((i + 0.5) / sprig_count))
        theta = i * 2.3999632 + rng.uniform(-0.35, 0.35)

        nx = math.sin(phi) * math.cos(theta)
        ny = math.sin(phi) * math.sin(theta)
        nz = math.cos(phi)

        # Bias slightly upward & fuller on sides so underside reveals branch forks cleanly
        z_scale = rz * (0.55 if nz < 0 else 1.0)
        rad_jit = rng.uniform(0.68, 1.12)
        pos = Vector((
            center.x + nx * rx * rad_jit,
            center.y + ny * ry * rad_jit,
            center.z + nz * z_scale * rad_jit,
        ))

        # Outward-and-slightly-upward orientation with natural botanical tumble
        out_dir = Vector((
            nx + rng.uniform(-0.35, 0.35),
            ny + rng.uniform(-0.35, 0.35),
            nz * 0.7 + 0.35 + rng.uniform(-0.25, 0.25),
        )).normalized()
        up_hint = Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), 1.0)).normalized()

        sprig_size = rng.uniform(0.95, 1.48)
        h_norm = max(0.0, min(1.0, (nz + 1.0) * 0.5 * 0.70 + tier_sun * 0.35))
        c_b = lerp_col(c_shadow, c_mid, h_norm)
        c_t = lerp_col(c_mid, c_sun, min(1.0, h_norm + 0.22))

        _add_curved_leaf_sprig(
            bm, uv_layer, col_layer,
            pos, out_dir, up_hint,
            sprig_size, sprig_size * rng.uniform(0.88, 1.12),
            bend=sprig_size * 0.20,
            col_base=c_b,
            col_tip=c_t,
        )

        # Add a second intersecting angled vane on ~50% of sprigs for rich 3D fullness from every viewpoint
        if i % 2 == 0:
            cross_dir = out_dir.cross(up_hint)
            if cross_dir.length < 1e-4:
                cross_dir = Vector((1, 0, 0))
            else:
                cross_dir.normalize()
            _add_curved_leaf_sprig(
                bm, uv_layer, col_layer,
                pos + Vector((0, 0, 0.06)),
                (cross_dir * 0.8 + Vector((0, 0, 0.5))).normalized(),
                out_dir,
                sprig_size * 0.88, sprig_size * 0.85,
                bend=sprig_size * 0.16,
                col_base=c_b,
                col_tip=c_t,
            )


def build_broadleaf_tree(filename, variant, bark_tex, leaf_tex):
    reset_scene()
    b_alb, b_nrm, b_rgh = bark_tex
    l_alb, l_nrm = leaf_tex

    m_bark = make_pbr_tex_mat("RainforestBark", b_alb, b_nrm, b_rgh, roughness=0.90, normal_strength=1.1)
    m_leaf = make_broadleaf_foliage_mat("BroadleafFoliage", l_alb, l_nrm, attr_name="Col")

    rng = random.Random(1001 if variant == "a" else 2002)

    bm_bark = bmesh.new()
    uv_bark = bm_bark.loops.layers.uv.new("UVMap")

    bm_leaf = bmesh.new()
    uv_leaf = bm_leaf.loops.layers.uv.new("UVMap")
    col_leaf = _ensure_vcol_layer(bm_leaf, "Col")

    if variant == "a":
        # Broad, spreading coastal/jungle broadleaf tree (~7.8m tall, ~6.8m wide)
        # 1. Slightly sinuous trunk
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [(0, 0, 0), (0.08, -0.05, 1.3), (-0.06, 0.07, 2.5), (0.04, 0.03, 3.65)],
            [0.42, 0.31, 0.25, 0.20],
            segs=10,
        )
        # 4 grounded buttress roots (staying compact within 0.78m radius)
        for bi in range(4):
            ba = bi * math.pi * 0.5 + 0.38
            _add_uv_branch_tube(
                bm_bark, uv_bark,
                [
                    (math.cos(ba) * 0.76, math.sin(ba) * 0.76, 0.0),
                    (math.cos(ba) * 0.42, math.sin(ba) * 0.42, 0.48),
                    (0.04, 0.02, 1.30),
                ],
                [0.11, 0.13, 0.08],
                segs=7,
            )

        # 5 Primary spreading boughs -> each splits into visible Y-fork secondary branches & twigs!
        bough_angles = [0.22, 1.48, 2.74, 3.98, 5.26]
        for idx, ang in enumerate(bough_angles):
            dx, dy = math.cos(ang), math.sin(ang)
            start_z = 3.05 + (idx % 2) * 0.25
            fork_pt = Vector((dx * 1.18, dy * 1.18, 4.18 + (idx % 2) * 0.18))
            tip_main = Vector((dx * 2.28, dy * 2.28, 4.98 + (idx % 2) * 0.22))
            _add_uv_branch_tube(
                bm_bark, uv_bark,
                [(0.03, 0.02, start_z), fork_pt, tip_main],
                [0.16, 0.11, 0.055],
                segs=7,
            )

            # Secondary Y-forks (left & right off each primary bough — clearly visible beneath canopy!)
            for side_s in (-1.0, 1.0):
                sub_ang = ang + side_s * (0.48 + rng.uniform(-0.08, 0.10))
                sdx, sdy = math.cos(sub_ang), math.sin(sub_ang)
                sub_mid = fork_pt + Vector((sdx * 0.75, sdy * 0.75, 0.58 + rng.uniform(0.0, 0.25)))
                sub_tip = sub_mid + Vector((sdx * 0.78, sdy * 0.78, 0.48 + rng.uniform(-0.08, 0.28)))
                _add_uv_branch_tube(
                    bm_bark, uv_bark,
                    [fork_pt, sub_mid, sub_tip],
                    [0.095, 0.062, 0.032],
                    segs=6,
                )
                # Layered leaf cluster around each secondary fork tip
                _add_leaf_subcrown(
                    bm_leaf, uv_leaf, col_leaf,
                    sub_tip + Vector((0, 0, 0.22)),
                    1.18, 1.15, 0.85,
                    sprig_count=10, rng=rng, tier_sun=0.52,
                )

            # Outer lower bough leaf cluster
            _add_leaf_subcrown(
                bm_leaf, uv_leaf, col_leaf,
                tip_main + Vector((dx * 0.25, dy * 0.25, 0.18)),
                1.25, 1.20, 0.82,
                sprig_count=11, rng=rng, tier_sun=0.35,
            )

        # Central upper crown forks rising from trunk top
        for ci in range(3):
            cang = ci * (2.0 * math.pi / 3.0) + 0.55
            cdx, cdy = math.cos(cang), math.sin(cang)
            c_mid = Vector((cdx * 0.55, cdy * 0.55, 4.95))
            c_tip = Vector((cdx * 1.10, cdy * 1.10, 6.15 + (ci % 2) * 0.25))
            _add_uv_branch_tube(
                bm_bark, uv_bark,
                [(0.04, 0.03, 3.55), c_mid, c_tip],
                [0.12, 0.08, 0.04],
                segs=6,
            )
            _add_leaf_subcrown(
                bm_leaf, uv_leaf, col_leaf,
                c_tip + Vector((0, 0, 0.35)),
                1.38, 1.32, 0.98,
                sprig_count=13, rng=rng, tier_sun=0.88,
            )

        # Topmost sunlit crown peak
        _add_leaf_subcrown(
            bm_leaf, uv_leaf, col_leaf,
            Vector((0.0, 0.0, 6.72)),
            1.45, 1.40, 0.96,
            sprig_count=14, rng=rng, tier_sun=0.98,
        )

    else:
        # Variant B: Tall emergent two-tiered broadleaf jungle tree (~9.5m tall, ~6.0m wide)
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [(0, 0, 0), (-0.07, 0.05, 1.9), (0.08, -0.06, 4.1), (0.02, 0.04, 6.05)],
            [0.44, 0.32, 0.24, 0.17],
            segs=10,
        )
        for bi in range(4):
            ba = bi * math.pi * 0.5 + 0.72
            _add_uv_branch_tube(
                bm_bark, uv_bark,
                [
                    (math.cos(ba) * 0.80, math.sin(ba) * 0.80, 0.0),
                    (math.cos(ba) * 0.44, math.sin(ba) * 0.44, 0.62),
                    (0.0, 0.0, 1.48),
                ],
                [0.12, 0.14, 0.09],
                segs=7,
            )

        # Lower branch tier (z = 3.9 -> 5.4m) with visible Y-forks
        for idx in range(4):
            ang = idx * math.pi * 0.5 + 0.42
            dx, dy = math.cos(ang), math.sin(ang)
            fork_pt = Vector((dx * 1.05, dy * 1.05, 4.68))
            tip_pt = Vector((dx * 1.88, dy * 1.88, 5.25))
            _add_uv_branch_tube(bm_bark, uv_bark, [(0.04, 0.0, 3.88), fork_pt, tip_pt], [0.14, 0.095, 0.045], segs=7)
            for side_s in (-1.0, 1.0):
                sang = ang + side_s * 0.52
                st = fork_pt + Vector((math.cos(sang) * 0.95, math.sin(sang) * 0.95, 0.62))
                _add_uv_branch_tube(bm_bark, uv_bark, [fork_pt, st], [0.075, 0.032], segs=6)
                _add_leaf_subcrown(bm_leaf, uv_leaf, col_leaf, st + Vector((0, 0, 0.18)), 1.05, 1.02, 0.76, sprig_count=9, rng=rng, tier_sun=0.35)
            _add_leaf_subcrown(bm_leaf, uv_leaf, col_leaf, tip_pt + Vector((0, 0, 0.18)), 1.15, 1.10, 0.78, sprig_count=10, rng=rng, tier_sun=0.28)

        # Upper branch tier (z = 5.6 -> 7.6m) with visible Y-forks
        for idx in range(5):
            ang = idx * (2.0 * math.pi / 5.0) + 0.30
            dx, dy = math.cos(ang), math.sin(ang)
            fork_pt = Vector((dx * 0.92, dy * 0.92, 6.65 + (idx % 2) * 0.18))
            tip_pt = Vector((dx * 1.72, dy * 1.72, 7.45 + (idx % 2) * 0.22))
            _add_uv_branch_tube(bm_bark, uv_bark, [(0.02, 0.04, 5.65), fork_pt, tip_pt], [0.13, 0.085, 0.042], segs=7)
            for side_s in (-1.0, 1.0):
                sang = ang + side_s * 0.46
                st = fork_pt + Vector((math.cos(sang) * 0.85, math.sin(sang) * 0.85, 0.82))
                _add_uv_branch_tube(bm_bark, uv_bark, [fork_pt, st], [0.068, 0.03], segs=6)
                _add_leaf_subcrown(bm_leaf, uv_leaf, col_leaf, st + Vector((0, 0, 0.20)), 1.05, 1.00, 0.80, sprig_count=9, rng=rng, tier_sun=0.72)
            _add_leaf_subcrown(bm_leaf, uv_leaf, col_leaf, tip_pt + Vector((0, 0, 0.22)), 1.18, 1.12, 0.86, sprig_count=10, rng=rng, tier_sun=0.68)

        # Sunlit emergent upper crown
        _add_leaf_subcrown(bm_leaf, uv_leaf, col_leaf, Vector((0.0, 0.0, 8.38)), 1.48, 1.42, 1.02, sprig_count=15, rng=rng, tier_sun=0.98)

    bmesh.ops.recalc_face_normals(bm_bark, faces=bm_bark.faces)
    bark_mesh = bpy.data.meshes.new("TrunkBark")
    bm_bark.to_mesh(bark_mesh)
    bm_bark.free()
    bark_obj = bpy.data.objects.new("TrunkBark", bark_mesh)
    bpy.context.collection.objects.link(bark_obj)
    bark_obj.data.materials.append(m_bark)

    bmesh.ops.recalc_face_normals(bm_leaf, faces=bm_leaf.faces)
    leaf_mesh = bpy.data.meshes.new("RainforestCanopy")
    bm_leaf.to_mesh(leaf_mesh)
    bm_leaf.free()
    leaf_obj = bpy.data.objects.new("RainforestCanopy", leaf_mesh)
    bpy.context.collection.objects.link(leaf_obj)
    leaf_obj.data.materials.append(m_leaf)

    ground_scene_to_zero()
    export_glb(filename)


if __name__ == "__main__":
    print("Generating procedural tree PBR textures...")
    palm_tex = generate_palm_bark_textures()
    bark_tex = generate_broadleaf_bark_textures()
    leaf_tex = generate_broadleaf_sprig_texture()

    print("Building refined coconut palm trees...")
    build_coconut_palm("palm_tree.glb", height=8.4, lean_x=1.45, lean_y=0.35, seed_off=0.0, palm_tex=palm_tex)
    build_coconut_palm("palm_tree_lean.glb", height=9.0, lean_x=2.75, lean_y=0.55, seed_off=0.8, palm_tex=palm_tex)

    print("Building refined broadleaf jungle/beach trees...")
    build_broadleaf_tree("rainforest_tree_a.glb", "a", bark_tex, leaf_tex)
    build_broadleaf_tree("rainforest_tree_b.glb", "b", bark_tex, leaf_tex)
    print("Done!")
