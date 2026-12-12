import bpy
import bmesh
import math
import os
import sys
import random
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_trees import (
    OUT_DIR,
    reset_scene,
    lerp_col,
    generate_broadleaf_bark_textures,
    generate_broadleaf_sprig_texture,
    make_pbr_tex_mat,
    make_broadleaf_foliage_mat,
    _ensure_vcol_layer,
    _add_uv_branch_tube,
    _add_curved_leaf_sprig,
    _add_leaf_subcrown,
    ground_scene_to_zero,
    export_glb,
)


def _finalize_foliage_objects(bm_bark, bm_leaf, m_bark, m_leaf, bark_name, leaf_name):
    bmesh.ops.recalc_face_normals(bm_bark, faces=bm_bark.faces)
    bark_mesh = bpy.data.meshes.new(bark_name)
    bm_bark.to_mesh(bark_mesh)
    bm_bark.free()
    bark_obj = bpy.data.objects.new(bark_name, bark_mesh)
    bpy.context.collection.objects.link(bark_obj)
    bark_obj.data.materials.append(m_bark)

    bmesh.ops.recalc_face_normals(bm_leaf, faces=bm_leaf.faces)
    leaf_mesh = bpy.data.meshes.new(leaf_name)
    bm_leaf.to_mesh(leaf_mesh)
    bm_leaf.free()
    leaf_obj = bpy.data.objects.new(leaf_name, leaf_mesh)
    bpy.context.collection.objects.link(leaf_obj)
    leaf_obj.data.materials.append(m_leaf)


def build_cliff_shrub(bark_tex, leaf_tex):
    """Build an irregular, textured tropical cliff shrub made of layered botanical leaf sprigs and woody stems."""
    reset_scene()
    b_alb, b_nrm, b_rgh = bark_tex
    l_alb, l_nrm = leaf_tex

    m_bark = make_pbr_tex_mat("CliffShrubBark", b_alb, b_nrm, b_rgh, roughness=0.92, normal_strength=1.0)
    m_leaf = make_broadleaf_foliage_mat("CliffShrubFoliage", l_alb, l_nrm, attr_name="Col")

    rng = random.Random(3101)

    bm_bark = bmesh.new()
    uv_bark = bm_bark.loops.layers.uv.new("UVMap")

    bm_leaf = bmesh.new()
    uv_leaf = bm_leaf.loops.layers.uv.new("UVMap")
    col_leaf = _ensure_vcol_layer(bm_leaf, "Col")

    # Gnarled woody shrub stems fanning out from the root crown
    stem_specs = [
        (0.20, 0.92, 0.78),
        (1.45, 0.85, 0.94),
        (2.75, 1.02, 0.72),
        (4.05, 0.88, 0.86),
        (5.25, 0.78, 0.68),
    ]
    for ang, reach, height in stem_specs:
        dx, dy = math.cos(ang), math.sin(ang)
        mid = Vector((dx * reach * 0.52, dy * reach * 0.52, height * 0.58))
        tip = Vector((dx * reach, dy * reach, height))
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [(0.0, 0.0, 0.0), mid, tip],
            [0.075, 0.048, 0.022],
            segs=6,
        )
        # Irregular leaf cluster around each stem tip
        _add_leaf_subcrown(
            bm_leaf, uv_leaf, col_leaf,
            tip + Vector((0, 0, 0.16)),
            0.78, 0.74, 0.54,
            sprig_count=6, rng=rng, tier_sun=0.52 + rng.uniform(-0.12, 0.18),
        )

    # Central fuller crown tuft (slightly offset for organic asymmetry)
    _add_leaf_subcrown(
        bm_leaf, uv_leaf, col_leaf,
        Vector((0.08, -0.05, 1.02)),
        0.92, 0.86, 0.66,
        sprig_count=8, rng=rng, tier_sun=0.86,
    )

    _finalize_foliage_objects(bm_bark, bm_leaf, m_bark, m_leaf, "CliffShrubStems", "CliffShrubLeaves")
    ground_scene_to_zero()
    export_glb("cliff_shrub.glb")


def build_cliff_tree_stunted(bark_tex, leaf_tex):
    """Build a small, wind-sculpted stunted tropical cliff tree with gnarled bark and irregular leaf clusters."""
    reset_scene()
    b_alb, b_nrm, b_rgh = bark_tex
    l_alb, l_nrm = leaf_tex

    m_bark = make_pbr_tex_mat("CliffTreeBark", b_alb, b_nrm, b_rgh, roughness=0.92, normal_strength=1.1)
    m_leaf = make_broadleaf_foliage_mat("CliffTreeFoliage", l_alb, l_nrm, attr_name="Col")

    rng = random.Random(4207)

    bm_bark = bmesh.new()
    uv_bark = bm_bark.loops.layers.uv.new("UVMap")

    bm_leaf = bmesh.new()
    uv_leaf = bm_leaf.loops.layers.uv.new("UVMap")
    col_leaf = _ensure_vcol_layer(bm_leaf, "Col")

    # Gnarled, leaning stunted cliff trunk (~2.3m to fork)
    _add_uv_branch_tube(
        bm_bark, uv_bark,
        [
            (0.0, 0.0, 0.0),
            (0.18, -0.08, 0.75),
            (0.32, 0.10, 1.55),
            (0.24, 0.16, 2.25),
        ],
        [0.26, 0.20, 0.16, 0.12],
        segs=8,
    )

    # Clinging rock-gripping roots at the base
    for ri in range(4):
        ra = ri * math.pi * 0.5 + 0.45
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [
                (math.cos(ra) * 0.62, math.sin(ra) * 0.62, 0.0),
                (math.cos(ra) * 0.34, math.sin(ra) * 0.34, 0.30),
                (0.06, -0.02, 0.68),
            ],
            [0.065, 0.085, 0.065],
            segs=6,
        )

    # 4 asymmetric twisted branches fanning outward like coastal karst bonsai/scrub trees
    branch_specs = [
        (0.35, 1.48, 2.85, 0.65),
        (1.82, 1.25, 3.25, 0.85),
        (3.38, 1.62, 2.65, 0.55),
        (4.85, 1.32, 3.05, 0.75),
    ]
    for ang, reach, top_z, sun_t in branch_specs:
        dx, dy = math.cos(ang), math.sin(ang)
        start_pt = Vector((0.24, 0.14, 1.95 + rng.uniform(-0.15, 0.22)))
        elbow = start_pt + Vector((dx * reach * 0.55, dy * reach * 0.55, (top_z - start_pt.z) * 0.62))
        tip = Vector((0.24 + dx * reach, 0.14 + dy * reach, top_z))
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [start_pt, elbow, tip],
            [0.10, 0.068, 0.030],
            segs=6,
        )
        # Secondary fork off elbow
        sub_ang = ang + rng.choice([-0.58, 0.58])
        sub_tip = elbow + Vector((math.cos(sub_ang) * 0.72, math.sin(sub_ang) * 0.72, 0.45 + rng.uniform(0.0, 0.25)))
        _add_uv_branch_tube(
            bm_bark, uv_bark,
            [elbow, sub_tip],
            [0.058, 0.024],
            segs=5,
        )

        # Layered botanical leaf sub-crowns at tips
        _add_leaf_subcrown(
            bm_leaf, uv_leaf, col_leaf,
            tip + Vector((0, 0, 0.18)),
            0.96, 0.90, 0.66,
            sprig_count=8, rng=rng, tier_sun=sun_t,
        )
        _add_leaf_subcrown(
            bm_leaf, uv_leaf, col_leaf,
            sub_tip + Vector((0, 0, 0.16)),
            0.78, 0.76, 0.56,
            sprig_count=6, rng=rng, tier_sun=min(1.0, sun_t + 0.14),
        )

    # Upper windswept crown tuft
    _add_leaf_subcrown(
        bm_leaf, uv_leaf, col_leaf,
        Vector((0.28, 0.18, 3.62)),
        1.12, 1.02, 0.72,
        sprig_count=10, rng=rng, tier_sun=0.95,
    )

    _finalize_foliage_objects(bm_bark, bm_leaf, m_bark, m_leaf, "CliffTreeBark", "CliffTreeCanopy")
    ground_scene_to_zero()
    export_glb("cliff_tree_stunted.glb")


def build_cliff_crevice_patch(bark_tex, leaf_tex):
    """Build a wider, low-hugging tropical foliage patch that clings organically to limestone crevices and ledges."""
    reset_scene()
    b_alb, b_nrm, b_rgh = bark_tex
    l_alb, l_nrm = leaf_tex

    m_bark = make_pbr_tex_mat("CreviceStemBark", b_alb, b_nrm, b_rgh, roughness=0.92, normal_strength=1.0)
    m_leaf = make_broadleaf_foliage_mat("CrevicePatchFoliage", l_alb, l_nrm, attr_name="Col")

    rng = random.Random(5309)

    bm_bark = bmesh.new()
    uv_bark = bm_bark.loops.layers.uv.new("UVMap")

    bm_leaf = bmesh.new()
    uv_leaf = bm_leaf.loops.layers.uv.new("UVMap")
    col_leaf = _ensure_vcol_layer(bm_leaf, "Col")

    # Creeping woody runners along a horizontal limestone ledge (wider along X, shallow depth along Y)
    runner_specs = [
        [(-0.15, 0.0, 0.35), (-0.85, -0.10, 0.42), (-1.45, -0.18, 0.28)],
        [(0.15, 0.0, 0.38), (0.82, -0.08, 0.48), (1.42, -0.16, 0.32)],
        [(0.0, 0.0, 0.32), (0.08, -0.26, 0.22), (0.14, -0.48, 0.06)],
    ]
    for pts in runner_specs:
        _add_uv_branch_tube(bm_bark, uv_bark, pts, [0.055, 0.038, 0.020], segs=5)

    # Overlapping irregular clinging leaf sub-clusters stretched horizontally across the ledge
    patch_centers = [
        (Vector((-1.15, -0.12, 0.48)), 0.72, 0.56, 0.46, 5, 0.45),
        (Vector((-0.38, -0.06, 0.64)), 0.82, 0.62, 0.54, 6, 0.72),
        (Vector((0.46, -0.08, 0.62)),  0.80, 0.60, 0.52, 6, 0.68),
        (Vector((1.18, -0.14, 0.46)),  0.68, 0.54, 0.44, 5, 0.48),
    ]
    for ctr, rx, ry, rz, cnt, sun_t in patch_centers:
        _add_leaf_subcrown(
            bm_leaf, uv_leaf, col_leaf,
            ctr, rx, ry, rz,
            sprig_count=cnt, rng=rng, tier_sun=sun_t,
        )

    # A few outward-draping sprigs spilling gently over the limestone lip (-Y is forward in Three.js +Z)
    c_shadow = (0.48, 0.62, 0.45)
    c_mid = (0.78, 0.90, 0.72)
    c_sun = (1.00, 1.05, 0.84)
    for i in range(6):
        fx = -1.15 + (i / 5.0) * 2.30 + rng.uniform(-0.14, 0.14)
        fz = 0.38 + rng.uniform(-0.10, 0.16)
        pos = Vector((fx, -0.34 + rng.uniform(-0.10, 0.06), fz))
        out_dir = Vector((rng.uniform(-0.25, 0.25), -0.82, -0.45)).normalized()
        up_hint = Vector((0.0, 0.25, 1.0)).normalized()
        sz = rng.uniform(0.88, 1.24)
        _add_curved_leaf_sprig(
            bm_leaf, uv_leaf, col_leaf,
            pos, out_dir, up_hint,
            sz, sz * 0.95,
            bend=sz * 0.18,
            col_base=lerp_col(c_shadow, c_mid, 0.45),
            col_tip=lerp_col(c_mid, c_sun, 0.65),
        )

    _finalize_foliage_objects(bm_bark, bm_leaf, m_bark, m_leaf, "CreviceStems", "CreviceLeaves")
    ground_scene_to_zero()
    export_glb("cliff_crevice_patch.glb")


if __name__ == "__main__":
    print("Generating shared tropical bark & botanical leaf-cluster textures...")
    bark_tex = generate_broadleaf_bark_textures()
    leaf_tex = generate_broadleaf_sprig_texture()

    print("Building textured karst cliff vegetation models...")
    build_cliff_shrub(bark_tex, leaf_tex)
    build_cliff_tree_stunted(bark_tex, leaf_tex)
    build_cliff_crevice_patch(bark_tex, leaf_tex)
    print("Done building karst cliff flora!")
