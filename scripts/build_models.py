import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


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


def make_mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0, double_sided=False):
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
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'OPAQUE'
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


def uv_project_all():
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
            bpy.ops.object.mode_set(mode='OBJECT')
            obj.select_set(False)


def ground_scene_to_zero():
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


def export_glb(filename):
    uv_project_all()
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_lights=False,
        export_apply=True,
        export_vertex_color='ACTIVE',
    )
    print(f"Exported {path}")


def add_tube(name, points, radii, mat, segments=10):
    curve_data = bpy.data.curves.new(name=name + "_curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.resolution_u = 8
    spline = curve_data.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        spline.points[i].radius = rad
    curve_data.bevel_depth = 1.0
    curve_data.bevel_resolution = max(2, segments // 4)
    curve_data.use_fill_caps = True
    curve_obj = bpy.data.objects.new(name + "_c", curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.context.view_layer.objects.active = curve_obj
    curve_obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    mesh_obj = bpy.context.active_object
    mesh_obj.name = name
    mesh_obj.data.materials.append(mat)
    for poly in mesh_obj.data.polygons:
        poly.use_smooth = True
    mesh_obj.select_set(False)
    return mesh_obj


def build_mushroom_balloon():
    reset_scene()
    m_purple = make_mat("CapPurple", (0.34, 0.09, 0.56), roughness=0.42, emission=(0.24, 0.05, 0.42), emission_strength=0.22)
    m_lime = make_mat("SpotLime", (0.52, 0.96, 0.14), roughness=0.3, emission=(0.48, 0.98, 0.12), emission_strength=0.65)
    m_gill = make_mat("GillViolet", (0.14, 0.05, 0.24), roughness=0.65, emission=(0.18, 0.08, 0.34), emission_strength=0.18)
    m_wicker = make_mat("Wicker", (0.68, 0.48, 0.25), roughness=0.85)
    m_wood = make_mat("WoodDark", (0.36, 0.22, 0.11), roughness=0.75)
    m_rope = make_mat("Rope", (0.82, 0.72, 0.48), roughness=0.9)
    m_burner = make_mat("BurnerGlow", (0.35, 0.95, 0.85), roughness=0.2, emission=(0.3, 0.98, 0.85), emission_strength=2.2)

    # Wicker Basket (z=0 to 1.35)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.25, depth=1.25, location=(0, 0, 0.65))
    basket = bpy.context.active_object
    basket.data.materials.append(m_wicker)
    # Rim torus
    bpy.ops.mesh.primitive_torus_add(major_radius=1.28, minor_radius=0.1, location=(0, 0, 1.3))
    rim = bpy.context.active_object
    rim.data.materials.append(m_wood)

    # 4 corner posts & suspension ropes up to gill ring
    for i in range(4):
        ang = i * math.pi / 2 + math.pi / 4
        x0, y0 = math.cos(ang) * 1.18, math.sin(ang) * 1.18
        x1, y1 = math.cos(ang) * 2.4, math.sin(ang) * 2.4
        add_tube(f"Post_{i}", [(x0, y0, 1.2), (x0, y0, 2.4)], [0.06, 0.05], m_wood)
        add_tube(f"Rope_{i}", [(x0, y0, 2.35), (x1, y1, 5.4)], [0.035, 0.035], m_rope)

    # Glowing burner frame & core
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.48, location=(0, 0, 3.0))
    burner = bpy.context.active_object
    burner.scale = (1.0, 1.0, 1.3)
    burner.data.materials.append(m_burner)

    # Central stalk / gill core
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.05, depth=1.6, location=(0, 0, 5.6))
    stalk = bpy.context.active_object
    stalk.data.materials.append(m_gill)

    # Rich Purple Mushroom Cap Dome (z=5.6 to 11.2, radius ~5.2)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=20, radius=5.2, location=(0, 0, 5.8))
    cap = bpy.context.active_object
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(cap.data)
    for v in bm.verts:
        if v.co.z < -0.4:
            v.co.z = -0.4 + (v.co.z + 0.4) * 0.1
        else:
            # Slight bell curve
            t = v.co.z / 5.2
            flare = 1.0 + 0.12 * math.sin(t * math.pi)
            v.co.x *= flare
            v.co.y *= flare
            v.co.z *= 0.95
    bmesh.update_edit_mesh(cap.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    cap.data.materials.append(m_purple)

    # Neatly pleated dark-violet gills underneath the cap rim
    num_gills = 40
    for i in range(num_gills):
        ang = (i / num_gills) * 2 * math.pi
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(math.cos(ang) * 3.1, math.sin(ang) * 3.1, 5.45))
        gill = bpy.context.active_object
        gill.scale = (3.9, 0.075, 0.52)
        gill.rotation_euler = (0, 0, ang)
        gill.data.materials.append(m_gill)

    # Bright Lime-Green Circular Spots across the purple cap
    spot_rings = [
        (0.0, 0.0, 10.65, 0.72),
        (2.1, 0.0, 9.85, 0.65),
        (-1.8, 1.4, 9.7, 0.58),
        (-1.2, -1.9, 9.65, 0.62),
        (1.1, 2.1, 9.5, 0.52),
        (1.6, -1.7, 9.55, 0.56),
    ]
    for idx in range(10):
        ang = idx * (2 * math.pi / 10) + 0.2
        r = 4.35
        spot_rings.append((math.cos(ang) * r, math.sin(ang) * r, 7.65 + 0.25 * math.sin(idx * 2.1), 0.55 if idx % 2 == 0 else 0.42))
    for idx in range(12):
        ang = idx * (2 * math.pi / 12)
        r = 5.3
        spot_rings.append((math.cos(ang) * r, math.sin(ang) * r, 6.35, 0.38))

    center_ref = Vector((0, 0, 5.8))
    for i, (sx, sy, sz, sr) in enumerate(spot_rings):
        pos = Vector((sx, sy, sz))
        normal = (pos - center_ref).normalized()
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=sr, depth=0.22, location=pos + normal * 0.05)
        spot = bpy.context.active_object
        spot.rotation_euler = normal.to_track_quat('Z', 'Y').to_euler()
        spot.data.materials.append(m_lime)

    ground_scene_to_zero()
    export_glb("mushroom_balloon.glb")


def build_crab():
    reset_scene()
    m_shell = make_mat("CrabShell", (0.92, 0.26, 0.16), roughness=0.35)
    m_amber = make_mat("CrabSpot", (0.98, 0.68, 0.14), roughness=0.35)
    m_eye = make_mat("CrabEye", (0.04, 0.04, 0.06), roughness=0.1)

    # Carapace
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.32, location=(0, 0, 0.22))
    body = bpy.context.active_object
    body.scale = (1.35, 1.0, 0.55)
    body.data.materials.append(m_shell)

    # Spots on shell
    for sx, sy in [(-0.14, 0.06), (0.14, 0.06), (0.0, -0.09)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.06, location=(sx, sy, 0.37))
        sp = bpy.context.active_object
        sp.scale = (1.0, 1.0, 0.35)
        sp.data.materials.append(m_amber)

    # Eyestalks
    for side in (-1, 1):
        add_tube(f"EyeStalk_{side}", [(side * 0.12, 0.22, 0.3), (side * 0.15, 0.28, 0.44)], [0.025, 0.02], m_shell)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.045, location=(side * 0.15, 0.29, 0.46))
        eye = bpy.context.active_object
        eye.data.materials.append(m_eye)

    # Claws
    for side in (-1, 1):
        add_tube(f"Arm_{side}", [(side * 0.28, 0.18, 0.2), (side * 0.45, 0.36, 0.28)], [0.045, 0.055], m_shell)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.11, location=(side * 0.46, 0.44, 0.32))
        claw = bpy.context.active_object
        claw.scale = (0.8, 1.35, 0.7)
        claw.data.materials.append(m_amber)

    # 6 Legs
    for side in (-1, 1):
        for idx, y_off in enumerate([-0.14, -0.02, 0.1]):
            add_tube(
                f"Leg_{side}_{idx}",
                [(side * 0.32, y_off, 0.18), (side * 0.52, y_off - 0.03, 0.22), (side * 0.62, y_off - 0.06, 0.02)],
                [0.032, 0.026, 0.015],
                m_shell,
            )

    ground_scene_to_zero()
    export_glb("crab.glb")


def build_sea_fan():
    reset_scene()
    m_coral = make_mat("CoralFan", (0.96, 0.38, 0.46), roughness=0.5, emission=(0.4, 0.1, 0.18), emission_strength=0.15)
    # Main stem + recursive-style coral branches
    branches = [
        [(0, 0, 0), (0, 0, 0.35), (-0.12, 0.02, 0.75), (-0.28, 0.04, 1.15)],
        [(0, 0, 0.32), (0.14, -0.02, 0.72), (0.32, -0.03, 1.12)],
        [(-0.12, 0.02, 0.75), (-0.02, 0.04, 1.1), (0.04, 0.05, 1.35)],
        [(0.14, -0.02, 0.72), (0.1, -0.04, 1.05), (0.16, -0.04, 1.32)],
        [(-0.22, 0.03, 0.95), (-0.42, 0.06, 1.15)],
        [(0.24, -0.02, 0.92), (0.45, -0.05, 1.08)],
    ]
    for i, pts in enumerate(branches):
        rads = [0.055 * (0.72 ** j) for j in range(len(pts))]
        add_tube(f"Fan_{i}", pts, rads, m_coral)
    ground_scene_to_zero()
    export_glb("sea_fan.glb")


def _bezier3(p0, p1, p2, p3, t):
    u = 1.0 - t
    return p0 * (u * u * u) + p1 * (3.0 * u * u * t) + p2 * (3.0 * u * t * t) + p3 * (t * t * t)


def _add_ringed_trunk(name, p0, p1, p2, p3, r_start, r_end, mat, rings=30, segs=10):
    bm = bmesh.new()
    prev_ring = None
    for i in range(rings + 1):
        t = i / rings
        pos = _bezier3(p0, p1, p2, p3, t)
        t_next = min(1.0, t + 0.02)
        t_prev = max(0.0, t - 0.02)
        tang = (_bezier3(p0, p1, p2, p3, t_next) - _bezier3(p0, p1, p2, p3, t_prev)).normalized()
        ref = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
        side_a = tang.cross(ref).normalized()
        side_b = tang.cross(side_a).normalized()

        # Root flare at base + natural coconut palm ring ridges
        flare = 1.38 * math.exp(-t * 9.5)
        base_r = r_start * (1.0 - t) + r_end * t
        ring_ridge = 1.0 + 0.08 * math.sin(i * math.pi)
        rad = base_r * (1.0 + flare * 0.35) * ring_ridge

        ring_verts = []
        for s in range(segs):
            ang = (s / segs) * 2.0 * math.pi
            offset = (side_a * math.cos(ang) + side_b * math.sin(ang)) * rad
            ring_verts.append(bm.verts.new(pos + offset))

        if prev_ring is not None:
            for s in range(segs):
                sn = (s + 1) % segs
                f = bm.faces.new((prev_ring[s], prev_ring[sn], ring_verts[sn], ring_verts[s]))
                f.smooth = True
        prev_ring = ring_verts

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def _ensure_vcol_layer(bm, name="Col"):
    layer = bm.loops.layers.color.get(name)
    if layer is None:
        layer = bm.loops.layers.color.new(name)
    return layer


def _set_face_vcols(col_layer, face, vert_cols, fallback):
    for loop in face.loops:
        c = vert_cols.get(loop.vert, fallback)
        loop[col_layer] = (c[0], c[1], c[2], 1.0)


# Shared sun-drenched tropical foliage palette (sRGB hex converted to linear)
FOLIAGE_SHADOW_DEEP = hex_lin("#063b1b")
FOLIAGE_SHADOW = hex_lin("#0b5723")
FOLIAGE_EMERALD = hex_lin("#158f32")
FOLIAGE_EMERALD_BRIGHT = hex_lin("#24b535")
FOLIAGE_TROPICAL = hex_lin("#4fd428")
FOLIAGE_LIME = hex_lin("#94eb23")
FOLIAGE_HIGHLIGHT = hex_lin("#c7fc35")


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

    # Tapered 3-sided rachis (central frond stem)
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

    # Dense pairs of curved, V-folded, tapering feathery leaflets along the rachis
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

        # Leaflet length envelope: compact near crown, sweeping in mid-frond, fine at tip
        env = math.sin(math.pow((u_t - 0.08) / 0.94, 0.78) * math.pi)
        leaf_len = (0.28 + 0.68 * max(0.0, env)) * (length / 3.4)
        leaf_w_max = 0.044 + 0.022 * max(0.0, env)
        leaf_droop = (0.22 + 0.34 * u_t) * (leaf_len / 0.85)

        # Frond gradient: deep jungle emerald near crown -> rich emerald mid -> bright yellow-green/lime on upper sunlit arch & outer tips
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


def _build_coconut_palm(filename, height, lean_x, lean_y, seed_off=0.0):
    reset_scene()
    m_trunk = make_mat("PalmTrunk", (0.43, 0.30, 0.19), roughness=0.88)
    m_heart = make_mat("PalmHeart", hex_lin("#0e6322"), roughness=0.58)
    m_stem = make_vcol_mat("PalmRachis", roughness=0.52, emission=hex_lin("#124d16"), emission_strength=0.08, double_sided=True)
    m_frond_bright = make_vcol_mat("PalmFrondBright", roughness=0.44, emission=hex_lin("#2e8f14"), emission_strength=0.14, double_sided=True)
    m_frond_rich = make_vcol_mat("PalmFrondRich", roughness=0.50, emission=hex_lin("#115c1a"), emission_strength=0.10, double_sided=True)
    m_nut_green = make_mat("CoconutGreen", hex_lin("#279c24"), roughness=0.48)
    m_nut_brown = make_mat("CoconutBrown", (0.34, 0.21, 0.10), roughness=0.68)

    p0 = Vector((0.0, 0.0, 0.0))
    p1 = Vector((lean_x * 0.22, lean_y * 0.22, height * 0.32))
    p2 = Vector((lean_x * 0.72, lean_y * 0.72, height * 0.68))
    p3 = Vector((lean_x, lean_y, height))
    _add_ringed_trunk("Trunk", p0, p1, p2, p3, 0.32, 0.13, m_trunk, rings=28, segs=10)

    top = p3

    # Green crown heart
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.17, depth=0.38, location=(top.x, top.y, top.z + 0.05))
    heart = bpy.context.active_object
    heart.data.materials.append(m_heart)

    # Coconut cluster tucked beneath the crown (joined into 1 mesh)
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

    # Build feathery arching fronds in 3 natural tiers using bmesh with rich vertex colors
    bm = bmesh.new()
    col_layer = _ensure_vcol_layer(bm)
    tiers = [
        # (count, base_angle_off, length, arch_height, droop, z_off, mat_idx, tier_sun)
        (4, 0.35 + seed_off, 2.65, 1.35, 1.05, 0.14, 1, 1.0),   # Upper sunlit young fronds (bright lime highlights)
        (5, 0.0 + seed_off, 3.45, 1.10, 1.65, 0.04, 1, 0.62),   # Mid main crown (rich emerald + lime tips)
        (5, 0.32 + seed_off, 3.65, 0.72, 2.25, -0.05, 2, 0.22), # Lower arching fronds (deep jungle green -> emerald)
    ]
    for count, ang_off, flen, farch, fdroop, fz, mat_idx, tier_sun in tiers:
        for i in range(count):
            ang = ang_off + (i / count) * 2.0 * math.pi + math.sin(i * 3.1 + seed_off) * 0.12
            _add_feathery_frond(
                bm,
                col_layer,
                top + Vector((0, 0, fz)),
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
    bpy.context.collection.objects.link(frond_obj)
    frond_obj.data.materials.append(m_stem)
    frond_obj.data.materials.append(m_frond_bright)
    frond_obj.data.materials.append(m_frond_rich)

    ground_scene_to_zero()
    export_glb(filename)


def build_palm_tree():
    _build_coconut_palm("palm_tree.glb", height=8.2, lean_x=1.25, lean_y=0.35, seed_off=0.0)


def build_palm_tree_lean():
    _build_coconut_palm("palm_tree_lean.glb", height=9.2, lean_x=2.35, lean_y=0.55, seed_off=0.8)


def _add_canopy_lobe(bm, col_layer, center, rx, ry, rz, seed, mat_idx, tier_bias=0.5):
    before = len(bm.faces)
    res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    verts = res["verts"]
    vert_cols = {}
    for v in verts:
        nx, ny, nz = v.co.x, v.co.y, v.co.z
        # Multi-frequency organic foliage scalloping + slightly flattened underside
        bump = (
            1.0
            + 0.15 * math.sin(nx * 3.6 + seed) * math.cos(ny * 3.4 - seed)
            + 0.09 * math.cos(nz * 4.2 + nx * 2.1 + seed * 1.7)
        )
        z_squash = 0.64 if nz < 0 else 0.96
        v.co.x = center.x + nx * rx * bump
        v.co.y = center.y + ny * ry * bump
        v.co.z = center.z + nz * rz * bump * z_squash

        # Sun-drenched 3-stop vertical + leaf-cluster variation:
        # deep jungle-green shadow underside -> rich emerald midtone -> bright yellow-green/lime sunlit crown top
        leaf_mottle = 0.5 + 0.5 * math.sin(nx * 6.5 + ny * 5.2 + seed * 2.1)
        h_raw = (nz + 1.0) * 0.5
        shade_t = max(0.0, min(1.0, h_raw * 0.72 + tier_bias * 0.34 + (leaf_mottle - 0.5) * 0.16))
        if shade_t < 0.42:
            c = lerp_col(FOLIAGE_SHADOW_DEEP, FOLIAGE_EMERALD, shade_t / 0.42)
        elif shade_t < 0.76:
            c = lerp_col(FOLIAGE_EMERALD, FOLIAGE_TROPICAL, (shade_t - 0.42) / 0.34)
        else:
            c = lerp_col(FOLIAGE_TROPICAL, FOLIAGE_HIGHLIGHT, (shade_t - 0.76) / 0.24)
        vert_cols[v] = c

    bm.faces.ensure_lookup_table()
    for f in bm.faces[before:]:
        f.material_index = mat_idx
        f.smooth = True
        _set_face_vcols(col_layer, f, vert_cols, FOLIAGE_EMERALD)


def _build_rainforest_tree(filename, variant):
    reset_scene()
    m_bark = make_mat("RainforestBark", (0.31, 0.22, 0.15), roughness=0.88)
    m_deep = make_vcol_mat("CanopyDeep", roughness=0.62)
    m_mid = make_vcol_mat("CanopyMid", roughness=0.54)
    m_top = make_vcol_mat("CanopySunlit", roughness=0.46)

    bark_objs = []
    if variant == "a":
        # Broad, multi-layered rounded umbrella rainforest tree (~7.8m tall)
        bark_objs.append(
            add_tube(
                "Trunk",
                [(0, 0, 0), (0.08, -0.04, 1.4), (-0.05, 0.06, 2.7), (0.04, 0.02, 3.8)],
                [0.44, 0.33, 0.28, 0.23],
                m_bark,
                segments=10,
            )
        )
        # Buttress roots
        for bi in range(4):
            ba = bi * math.pi * 0.5 + 0.35
            bark_objs.append(
                add_tube(
                    f"Buttress_{bi}",
                    [(math.cos(ba) * 0.82, math.sin(ba) * 0.82, 0.0), (math.cos(ba) * 0.42, math.sin(ba) * 0.42, 0.55), (0.04, 0.02, 1.35)],
                    [0.14, 0.16, 0.10],
                    m_bark,
                    segments=8,
                )
            )
        # Spreading primary boughs
        bough_angles = [0.2, 1.45, 2.75, 4.0, 5.25]
        for idx, ang in enumerate(bough_angles):
            dx, dy = math.cos(ang), math.sin(ang)
            bark_objs.append(
                add_tube(
                    f"Bough_{idx}",
                    [(0.02, 0.02, 3.2), (dx * 1.15, dy * 1.15, 4.15), (dx * 2.15, dy * 2.15, 4.95)],
                    [0.18, 0.13, 0.08],
                    m_bark,
                    segments=8,
                )
            )
        _join_objects(bark_objs, "TrunkBark")

        bm = bmesh.new()
        col_layer = _ensure_vcol_layer(bm)
        # Tier 1: Lower wide canopy pillows (deep jungle green underside -> rich emerald)
        for idx, ang in enumerate(bough_angles):
            dx, dy = math.cos(ang), math.sin(ang)
            _add_canopy_lobe(bm, col_layer, Vector((dx * 2.05, dy * 2.05, 4.95 + (idx % 2) * 0.25)), 1.65, 1.55, 1.15, idx * 1.7, 0, tier_bias=0.18)
        # Tier 2: Mid rounded canopy domes (rich emerald -> sunlit tropical green)
        for idx in range(5):
            ang = idx * (2.0 * math.pi / 5.0) + 0.62
            _add_canopy_lobe(bm, col_layer, Vector((math.cos(ang) * 1.25, math.sin(ang) * 1.25, 5.75 + (idx % 2) * 0.2)), 1.68, 1.62, 1.28, 10.0 + idx * 1.9, 1, tier_bias=0.55)
        # Tier 3: Sunlit rounded crown lobes (emerald -> bright yellow-green & lime tops)
        for idx, (cx, cy, cz, cr) in enumerate([(0.0, 0.0, 6.55, 1.75), (0.95, 0.65, 6.35, 1.35), (-0.85, -0.55, 6.40, 1.32)]):
            _add_canopy_lobe(bm, col_layer, Vector((cx, cy, cz)), cr, cr * 0.95, cr * 0.78, 22.0 + idx * 2.3, 2, tier_bias=0.92)
    else:
        # Tall emergent two-tiered rainforest canopy tree (~9.8m tall)
        bark_objs.append(
            add_tube(
                "Trunk",
                [(0, 0, 0), (-0.06, 0.05, 2.0), (0.08, -0.05, 4.2), (0.02, 0.04, 6.2)],
                [0.48, 0.35, 0.27, 0.20],
                m_bark,
                segments=10,
            )
        )
        for bi in range(4):
            ba = bi * math.pi * 0.5 + 0.75
            bark_objs.append(
                add_tube(
                    f"Buttress_{bi}",
                    [(math.cos(ba) * 0.88, math.sin(ba) * 0.88, 0.0), (math.cos(ba) * 0.45, math.sin(ba) * 0.45, 0.68), (0.0, 0.0, 1.55)],
                    [0.15, 0.16, 0.11],
                    m_bark,
                    segments=8,
                )
            )
        for idx in range(4):
            ang = idx * math.pi * 0.5 + 0.4
            dx, dy = math.cos(ang), math.sin(ang)
            bark_objs.append(add_tube(f"LowerBough_{idx}", [(0.04, 0.0, 4.0), (dx * 1.55, dy * 1.55, 4.95)], [0.15, 0.08], m_bark, segments=8))
        for idx in range(4):
            ang = idx * math.pi * 0.5 + 1.1
            dx, dy = math.cos(ang), math.sin(ang)
            bark_objs.append(add_tube(f"UpperBough_{idx}", [(0.02, 0.04, 5.8), (dx * 1.45, dy * 1.45, 7.1)], [0.14, 0.08], m_bark, segments=8))
        _join_objects(bark_objs, "TrunkBark")

        bm = bmesh.new()
        col_layer = _ensure_vcol_layer(bm)
        # Lower tier collar
        for idx in range(4):
            ang = idx * math.pi * 0.5 + 0.4
            _add_canopy_lobe(bm, col_layer, Vector((math.cos(ang) * 1.65, math.sin(ang) * 1.65, 5.15)), 1.55, 1.50, 1.05, 3.0 + idx * 1.8, 0, tier_bias=0.18)
        # Upper mid crown
        for idx in range(5):
            ang = idx * (2.0 * math.pi / 5.0) + 0.3
            _add_canopy_lobe(bm, col_layer, Vector((math.cos(ang) * 1.38, math.sin(ang) * 1.38, 7.15 + (idx % 2) * 0.25)), 1.55, 1.52, 1.25, 14.0 + idx * 2.1, 1, tier_bias=0.58)
        # Emergent sunlit rounded top
        for idx, (cx, cy, cz, cr) in enumerate([(0.0, 0.0, 8.25, 1.72), (0.75, -0.7, 7.95, 1.28), (-0.7, 0.75, 8.05, 1.25)]):
            _add_canopy_lobe(bm, col_layer, Vector((cx, cy, cz)), cr, cr * 0.96, cr * 0.82, 28.0 + idx * 2.5, 2, tier_bias=0.95)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    canopy_mesh = bpy.data.meshes.new("RainforestCanopy")
    bm.to_mesh(canopy_mesh)
    bm.free()
    canopy_obj = bpy.data.objects.new("RainforestCanopy", canopy_mesh)
    bpy.context.collection.objects.link(canopy_obj)
    canopy_obj.data.materials.append(m_deep)
    canopy_obj.data.materials.append(m_mid)
    canopy_obj.data.materials.append(m_top)

    ground_scene_to_zero()
    export_glb(filename)


def build_rainforest_tree_a():
    _build_rainforest_tree("rainforest_tree_a.glb", "a")


def build_rainforest_tree_b():
    _build_rainforest_tree("rainforest_tree_b.glb", "b")


def _add_vine_leaf(bm, col_layer, attach_pt, out_dir, side_dir, length, width, droop, mat_idx, base_col, tip_col):
    w_dir = out_dir.cross(Vector((0, 0, 1)))
    if w_dir.length < 1e-4:
        w_dir = side_dir
    else:
        w_dir.normalize()
    p0 = attach_pt
    p1 = attach_pt + out_dir * (length * 0.42) + Vector((0, 0, -droop * 0.25))
    p2 = attach_pt + out_dir * length + Vector((0, 0, -droop))
    v0 = bm.verts.new(p0)
    v1_l = bm.verts.new(p1 - w_dir * width)
    v1_r = bm.verts.new(p1 + w_dir * width)
    v2 = bm.verts.new(p2)
    mid_col = lerp_col(base_col, tip_col, 0.55)
    vert_cols = {
        v0: base_col,
        v1_l: mid_col,
        v1_r: mid_col,
        v2: tip_col,
    }
    f = bm.faces.new((v0, v1_r, v2, v1_l))
    f.material_index = mat_idx
    _set_face_vcols(col_layer, f, vert_cols, mid_col)


def _add_hanging_vine_strand(bm, col_layer, root_pt, length, outward_bow, seed, stem_mat_idx, leaf_a_idx, leaf_b_idx):
    segs = 10
    pts = []
    for i in range(segs + 1):
        t = i / segs
        sway_x = math.sin(t * 4.2 + seed) * 0.16
        # Drapes outward toward -Y (which maps to +Z forward in Three.js) and downward along -Z
        out_y = -outward_bow * math.sin(t * math.pi * 0.75) - 0.18 * t
        pts.append(root_pt + Vector((sway_x, out_y, -length * t)))

    vert_cols = {}
    prev_ring = None
    for i, pt in enumerate(pts):
        t = i / segs
        r = 0.026 * (1.0 - 0.65 * t)
        v0 = bm.verts.new(pt + Vector((0, -r, 0)))
        v1 = bm.verts.new(pt + Vector((-r, r * 0.6, 0)))
        v2 = bm.verts.new(pt + Vector((r, r * 0.6, 0)))
        stem_col = lerp_col(FOLIAGE_SHADOW_DEEP, FOLIAGE_EMERALD, 0.3 + 0.5 * t)
        vert_cols[v0] = stem_col
        vert_cols[v1] = stem_col
        vert_cols[v2] = stem_col
        ring = (v0, v1, v2)
        if prev_ring is not None:
            for k in range(3):
                kn = (k + 1) % 3
                f = bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
                f.material_index = stem_mat_idx
                _set_face_vcols(col_layer, f, vert_cols, stem_col)
        prev_ring = ring

        if i >= 1:
            for side_s in (-1.0, 1.0):
                ang_off = side_s * (0.65 + 0.35 * math.sin(i * 1.9 + seed))
                out_dir = Vector((math.sin(ang_off), -math.cos(ang_off) * 0.72, -0.35)).normalized()
                l_len = (0.28 + 0.10 * math.sin(i * 2.3 + seed)) * (1.0 - 0.35 * t)
                is_bright = (i + (1 if side_s > 0 else 0)) % 2 != 0
                base_c = lerp_col(FOLIAGE_SHADOW_DEEP, FOLIAGE_EMERALD, 0.45 + 0.35 * t)
                tip_c = FOLIAGE_LIME if is_bright else FOLIAGE_EMERALD_BRIGHT
                _add_vine_leaf(
                    bm,
                    col_layer,
                    pt,
                    out_dir,
                    Vector((1, 0, 0)),
                    l_len,
                    l_len * 0.42,
                    0.12,
                    leaf_b_idx if is_bright else leaf_a_idx,
                    base_c,
                    tip_c,
                )


def build_cliff_shrub():
    reset_scene()
    m_bush_dark = make_vcol_mat("ShrubDark", roughness=0.56, emission=hex_lin("#0a3b14"), emission_strength=0.06)
    m_bush_bright = make_vcol_mat("ShrubBright", roughness=0.44, emission=hex_lin("#247a12"), emission_strength=0.10)
    m_vine_stem = make_vcol_mat("VineStem", roughness=0.64, emission=hex_lin("#0a3812"), emission_strength=0.05, double_sided=True)
    m_vine_leaf = make_vcol_mat("VineLeaf", roughness=0.44, emission=hex_lin("#1c7014"), emission_strength=0.10, double_sided=True)

    # Note: Keep z=0 at the ledge/crevice root so trailing vines drape BELOW z=0 along -Y (Three.js +Z)!
    bm = bmesh.new()
    col_layer = _ensure_vcol_layer(bm)
    bush_lobes = [
        (0.0, 0.0, 0.42, 0.95, 0.85, 0.65, 1.0, 0, 0.25),
        (-0.68, -0.18, 0.34, 0.72, 0.66, 0.54, 2.3, 0, 0.22),
        (0.72, -0.14, 0.36, 0.74, 0.64, 0.55, 3.7, 0, 0.25),
        (-0.25, -0.35, 0.68, 0.68, 0.62, 0.52, 5.1, 1, 0.80),
        (0.32, -0.22, 0.74, 0.66, 0.60, 0.50, 6.4, 1, 0.88),
        (0.0, 0.22, 0.62, 0.75, 0.65, 0.58, 7.9, 1, 0.85),
    ]
    for cx, cy, cz, rx, ry, rz, seed, midx, t_bias in bush_lobes:
        _add_canopy_lobe(bm, col_layer, Vector((cx, cy, cz)), rx, ry, rz, seed, midx, tier_bias=t_bias)

    # Radiating broad tropical shrub leaves (no hanging vines)
    for i in range(14):
        ang = (i / 14.0) * 2.0 * math.pi
        attach = Vector((math.cos(ang) * 0.62, math.sin(ang) * 0.52, 0.35 + (i % 3) * 0.16))
        out_d = Vector((math.cos(ang), math.sin(ang), 0.28)).normalized()
        _add_vine_leaf(
            bm,
            col_layer,
            attach,
            out_d,
            Vector((-math.sin(ang), math.cos(ang), 0)),
            0.52,
            0.20,
            0.16,
            3,
            FOLIAGE_EMERALD,
            FOLIAGE_LIME if i % 2 == 0 else FOLIAGE_HIGHLIGHT,
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("CliffShrub")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("CliffShrub", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(m_bush_dark)
    obj.data.materials.append(m_bush_bright)
    obj.data.materials.append(m_vine_stem)
    obj.data.materials.append(m_vine_leaf)

    export_glb("cliff_shrub.glb")


def build_cliff_vines():
    reset_scene()
    m_bush = make_vcol_mat("CreviceBush", roughness=0.54, emission=hex_lin("#0e4a18"), emission_strength=0.08)
    m_stem = make_vcol_mat("VineStem", roughness=0.64, emission=hex_lin("#0a3812"), emission_strength=0.05, double_sided=True)
    m_leaf_a = make_vcol_mat("VineLeafEmerald", roughness=0.46, emission=hex_lin("#136119"), emission_strength=0.10, double_sided=True)
    m_leaf_b = make_vcol_mat("VineLeafLime", roughness=0.40, emission=hex_lin("#2e8a14"), emission_strength=0.12, double_sided=True)

    # Origin (0,0,0) at cliff crevice; vines cascade downward (-Z) and slightly outward (-Y -> Three.js +Z)
    bm = bmesh.new()
    col_layer = _ensure_vcol_layer(bm)
    for cx, cy, cz, rx, ry, rz, seed in [
        (0.0, 0.05, 0.28, 0.85, 0.55, 0.45, 1.2),
        (-0.72, -0.05, 0.22, 0.62, 0.48, 0.40, 2.8),
        (0.76, -0.04, 0.24, 0.64, 0.48, 0.40, 4.1),
    ]:
        _add_canopy_lobe(bm, col_layer, Vector((cx, cy, cz)), rx, ry, rz, seed, 0, tier_bias=0.52)

    strands = [
        (-1.15, -0.18, 3.2, 0.35),
        (-0.82, -0.26, 4.6, 0.45),
        (-0.46, -0.32, 5.8, 0.52),
        (-0.10, -0.34, 6.4, 0.48),
        (0.28, -0.32, 5.4, 0.50),
        (0.66, -0.26, 4.4, 0.44),
        (1.04, -0.18, 3.4, 0.36),
    ]
    for idx, (sx, sy, slen, bow) in enumerate(strands):
        _add_hanging_vine_strand(bm, col_layer, Vector((sx, sy, 0.15)), slen, bow, idx * 2.1, 1, 2, 3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("CliffVines")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("CliffVines", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(m_bush)
    obj.data.materials.append(m_stem)
    obj.data.materials.append(m_leaf_a)
    obj.data.materials.append(m_leaf_b)

    export_glb("cliff_vines.glb")


def build_magic_mushroom():
    reset_scene()
    m_stem = make_mat("ShroomStem", (0.86, 0.82, 0.94), roughness=0.55)
    m_cap = make_mat("ShroomCap", (0.42, 0.16, 0.72), roughness=0.38, emission=(0.28, 0.12, 0.65), emission_strength=0.45)
    m_spot = make_mat("ShroomSpot", (0.28, 0.95, 0.78), roughness=0.25, emission=(0.25, 0.95, 0.8), emission_strength=0.8)
    m_gill = make_mat("ShroomGill", (0.2, 0.08, 0.36), roughness=0.6)

    add_tube("Stem", [(0, 0, 0), (0.04, 0, 0.38), (0.02, 0, 0.72)], [0.14, 0.1, 0.09], m_stem)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=0.46, location=(0.02, 0, 0.72))
    cap = bpy.context.active_object
    cap.scale = (1.1, 1.1, 0.68)
    cap.data.materials.append(m_cap)

    for i in range(18):
        ang = (i / 18) * 2 * math.pi
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.02 + math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.68))
        g = bpy.context.active_object
        g.scale = (0.34, 0.015, 0.08)
        g.rotation_euler = (0, 0, ang)
        g.data.materials.append(m_gill)

    for sx, sy, sz, sr in [(0.02, 0, 1.03, 0.08), (0.22, 0.18, 0.92, 0.06), (-0.2, 0.15, 0.93, 0.06), (0.14, -0.22, 0.91, 0.055), (-0.18, -0.18, 0.92, 0.065)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=sr, location=(sx, sy, sz))
        sp = bpy.context.active_object
        sp.scale = (1.0, 1.0, 0.45)
        sp.data.materials.append(m_spot)

    ground_scene_to_zero()
    export_glb("magic_mushroom.glb")


def build_tropical_fern():
    reset_scene()
    m_leaf = make_vcol_mat("FernLeaf", roughness=0.46, double_sided=True)
    m_flower = make_mat("Hibiscus", (0.98, 0.36, 0.48), roughness=0.4, emission=(0.45, 0.12, 0.18), emission_strength=0.18)
    m_stamen = make_mat("Stamen", (0.98, 0.76, 0.18), roughness=0.3)

    # Multi-tier arched tropical fern fronds with deep jungle center, rich emerald mid, and lime sunlit tips
    bm = bmesh.new()
    col_layer = _ensure_vcol_layer(bm)
    vert_cols = {}
    frond_tiers = [
        (8, 0.0, 0.72, 0.24, 0.16, 0.10, 0.55),   # Lower broad emerald fronds
        (6, 0.26, 0.56, 0.36, 0.22, 0.14, 0.92),  # Upper sunlit lime-tipped fronds
    ]
    for count, ang_off, flen, z_lift, z_base, w_max, sun_tier in frond_tiers:
        for i in range(count):
            ang = ang_off + (i / count) * 2.0 * math.pi
            dx, dy = math.cos(ang), math.sin(ang)
            fwd = Vector((dx, dy, 0.0))
            side = Vector((-dy, dx, 0.0))
            steps = 5
            rows = []
            for s in range(steps):
                t = s / (steps - 1)
                hw = w_max * math.sin(max(0.08, t) * math.pi * 0.85) + (0.025 if s == 0 else 0.0)
                if s == steps - 1:
                    hw = 0.012
                z = z_base + z_lift * math.sin(t * math.pi * 0.72) - 0.10 * (t * t)
                cp = fwd * (0.06 + flen * t) + Vector((0, 0, z))
                vl = bm.verts.new(cp - side * hw + Vector((0, 0, -hw * 0.18)))
                vc = bm.verts.new(cp + Vector((0, 0, hw * 0.12)))
                vr = bm.verts.new(cp + side * hw + Vector((0, 0, -hw * 0.18)))
                c_mid = lerp_col(FOLIAGE_SHADOW_DEEP, lerp_col(FOLIAGE_EMERALD, FOLIAGE_LIME, sun_tier), t ** 0.75)
                if t > 0.65:
                    c_mid = lerp_col(c_mid, FOLIAGE_HIGHLIGHT, ((t - 0.65) / 0.35) * sun_tier)
                c_edge = lerp_col(FOLIAGE_SHADOW, c_mid, 0.88)
                vert_cols[vl] = c_edge
                vert_cols[vc] = c_mid
                vert_cols[vr] = c_edge
                rows.append((vl, vc, vr))
            for r_i in range(len(rows) - 1):
                al, ac, ar = rows[r_i]
                bl, bc, br = rows[r_i + 1]
                f1 = bm.faces.new((al, ac, bc, bl))
                f2 = bm.faces.new((ac, ar, br, bc))
                _set_face_vcols(col_layer, f1, vert_cols, FOLIAGE_EMERALD)
                _set_face_vcols(col_layer, f2, vert_cols, FOLIAGE_EMERALD)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    fern_mesh = bpy.data.meshes.new("FernFronds")
    bm.to_mesh(fern_mesh)
    bm.free()
    fern_obj = bpy.data.objects.new("FernFronds", fern_mesh)
    bpy.context.collection.objects.link(fern_obj)
    fern_obj.data.materials.append(m_leaf)

    # Tropical flower in center
    for i in range(5):
        ang = (i / 5) * 2 * math.pi
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.14, location=(math.cos(ang) * 0.14, math.sin(ang) * 0.14, 0.48))
        p = bpy.context.active_object
        p.scale = (1.2, 0.9, 0.25)
        p.rotation_euler = (0, -0.25, ang)
        p.data.materials.append(m_flower)

    add_tube("Stamen", [(0, 0, 0.44), (0.02, 0.02, 0.64)], [0.02, 0.025], m_stamen)
    ground_scene_to_zero()
    export_glb("tropical_fern.glb")


def build_magnifying_lens():
    reset_scene()
    m_teal = make_mat("SuitTeal", (0.05, 0.56, 0.58), roughness=0.42)
    m_coral = make_mat("SuitCoral", (0.96, 0.42, 0.48), roughness=0.38)
    m_amber = make_mat("SuitAmber", (0.96, 0.66, 0.16), roughness=0.3, metallic=0.4, emission=(0.95, 0.6, 0.1), emission_strength=0.25)
    m_brass = make_mat("LensFrame", (0.85, 0.68, 0.26), roughness=0.25, metallic=0.8)
    m_glass = make_mat("LensGlass", (0.58, 0.96, 0.98), roughness=0.08, emission=(0.35, 0.92, 0.95), emission_strength=0.3, alpha=0.28)

    # Researcher forearm + glove in teal suit with coral-pink & amber highlights
    add_tube("Forearm", [(0.16, -0.42, -0.22), (0.06, -0.18, -0.1), (0.01, -0.02, -0.02)], [0.065, 0.055, 0.048], m_teal)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.058, minor_radius=0.014, location=(0.06, -0.18, -0.1))
    cuff = bpy.context.active_object
    cuff.rotation_euler = (1.1, 0.2, 0.4)
    cuff.data.materials.append(m_coral)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10, radius=0.052, location=(0.0, 0.0, 0.0))
    hand = bpy.context.active_object
    hand.scale = (0.9, 1.15, 0.8)
    hand.data.materials.append(m_teal)

    # Magnifying lens handle & sleek thin-rimmed frame
    add_tube("Handle", [(0.0, 0.0, -0.02), (0.0, 0.06, 0.125)], [0.016, 0.018], m_coral)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.145, minor_radius=0.0085, location=(0.0, 0.06, 0.27))
    frame = bpy.context.active_object
    frame.rotation_euler = (math.pi / 2, 0, 0)
    frame.data.materials.append(m_brass)

    bpy.ops.mesh.primitive_torus_add(major_radius=0.153, minor_radius=0.0038, location=(0.0, 0.06, 0.27))
    glow_ring = bpy.context.active_object
    glow_ring.rotation_euler = (math.pi / 2, 0, 0)
    glow_ring.data.materials.append(m_amber)

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.140, depth=0.006, location=(0.0, 0.06, 0.27))
    glass = bpy.context.active_object
    glass.rotation_euler = (math.pi / 2, 0, 0)
    glass.data.materials.append(m_glass)

    export_glb("magnifying_lens.glb")


def build_mycoral_variants():
    # 1. True Hyphae (uniform parallel walls, delicate septa)
    reset_scene()
    m_base = make_mat("TrueBase", (0.92, 0.44, 0.58), roughness=0.45, emission=(0.45, 0.14, 0.25), emission_strength=0.22)
    m_ring = make_mat("TrueSeptum", (0.98, 0.85, 0.55), roughness=0.35, emission=(0.95, 0.8, 0.4), emission_strength=0.35)
    for ang, dx, dy in [(0, 0, 0), (0.5, 0.16, 0.08), (-0.6, -0.18, -0.06)]:
        pts = [(0, 0, 0), (dx * 0.4, dy * 0.4, 0.42), (dx, dy, 0.92), (dx * 1.4, dy * 1.4, 1.28)]
        add_tube(f"TrueBranch_{ang}", pts, [0.055, 0.055, 0.052, 0.048], m_base)
    for h in [0.35, 0.68, 1.0]:
        bpy.ops.mesh.primitive_torus_add(major_radius=0.062, minor_radius=0.01, location=(0, 0, h))
        r = bpy.context.active_object
        r.data.materials.append(m_ring)
    ground_scene_to_zero()
    export_glb("mycoral_true.glb")

    # 2. Pseudohyphae (constricted sausage-link budding chains)
    reset_scene()
    m_p = make_mat("PseudoBase", (0.98, 0.58, 0.34), roughness=0.4, emission=(0.55, 0.24, 0.08), emission_strength=0.24)
    chains = [
        [(0, 0, 0.14), (0.03, 0.01, 0.38), (0.08, 0.03, 0.62), (0.14, 0.04, 0.86), (0.18, 0.05, 1.1)],
        [(0.03, 0.01, 0.38), (-0.16, 0.08, 0.58), (-0.28, 0.14, 0.8), (-0.36, 0.18, 1.02)],
        [(0.08, 0.03, 0.62), (0.28, -0.1, 0.82), (0.4, -0.16, 1.04)],
    ]
    for ci, ch in enumerate(chains):
        for li, (x, y, z) in enumerate(ch):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10, radius=0.095, location=(x, y, z))
            seg = bpy.context.active_object
            seg.scale = (0.72, 0.72, 1.38)
            seg.data.materials.append(m_p)
    ground_scene_to_zero()
    export_glb("mycoral_pseudo.glb")

    # 3. Septated Hyphae (pronounced segmented cross-walls, 45-degree branching)
    reset_scene()
    m_s = make_mat("SeptateBase", (0.22, 0.84, 0.78), roughness=0.42, emission=(0.1, 0.55, 0.52), emission_strength=0.25)
    m_wall = make_mat("SeptateWall", (0.98, 0.94, 0.62), roughness=0.3, emission=(0.95, 0.9, 0.5), emission_strength=0.5)
    add_tube("MainStalk", [(0, 0, 0), (0.02, 0, 0.5), (0.05, 0, 1.05), (0.08, 0, 1.38)], [0.07, 0.068, 0.064, 0.055], m_s)
    add_tube("Fork45A", [(0.02, 0, 0.48), (0.28, 0.1, 0.82), (0.48, 0.18, 1.15)], [0.06, 0.056, 0.048], m_s)
    add_tube("Fork45B", [(0.04, 0, 0.72), (-0.24, -0.08, 1.05), (-0.42, -0.14, 1.32)], [0.058, 0.052, 0.045], m_s)
    for hz in [0.22, 0.44, 0.68, 0.92, 1.16]:
        bpy.ops.mesh.primitive_torus_add(major_radius=0.072, minor_radius=0.014, location=(0.03, 0, hz))
        w = bpy.context.active_object
        w.data.materials.append(m_wall)
    ground_scene_to_zero()
    export_glb("mycoral_septate.glb")

    # 4. Aseptate Hyphae (broad ribbon-like continuous tubes, 90-degree branching, no septa)
    reset_scene()
    m_a = make_mat("AseptateBase", (0.68, 0.42, 0.96), roughness=0.38, emission=(0.35, 0.18, 0.62), emission_strength=0.26)
    add_tube("BroadMain", [(0, 0, 0), (0.05, 0.02, 0.45), (-0.04, -0.02, 0.9), (0.04, 0.03, 1.3)], [0.11, 0.125, 0.115, 0.095], m_a)
    add_tube("RightAngleA", [(0.03, 0.01, 0.48), (0.36, 0.05, 0.52), (0.56, 0.08, 0.78)], [0.095, 0.09, 0.075], m_a)
    add_tube("RightAngleB", [(-0.02, -0.01, 0.82), (-0.38, -0.04, 0.85), (-0.54, -0.06, 1.12)], [0.092, 0.085, 0.072], m_a)
    ground_scene_to_zero()
    export_glb("mycoral_aseptate.glb")


if __name__ == "__main__":
    import sys
    lens_only = "--lens-only" in sys.argv
    if lens_only:
        build_magnifying_lens()
        sys.exit(0)
    flora_only = "--flora-only" in sys.argv
    if not flora_only:
        build_mushroom_balloon()
        build_crab()
        build_sea_fan()
        build_magic_mushroom()
        build_magnifying_lens()
        build_mycoral_variants()
    build_tropical_fern()
    build_palm_tree()
    build_palm_tree_lean()
    build_rainforest_tree_a()
    build_rainforest_tree_b()
    build_cliff_shrub()
    build_cliff_vines()
