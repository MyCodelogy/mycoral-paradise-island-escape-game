import bpy
import bmesh
import math
import os
from mathutils import Vector

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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


def build_escape_boat():
    """Stylized wooden boat painted purple with lime-green spots matching mushroom_balloon.glb."""
    reset_scene()

    m_purple = make_mat(
        "BoatPurple",
        (0.34, 0.09, 0.56),
        roughness=0.42,
        emission=(0.24, 0.05, 0.42),
        emission_strength=0.18,
        double_sided=True,
    )
    m_lime = make_mat(
        "BoatSpotLime",
        (0.52, 0.96, 0.14),
        roughness=0.28,
        emission=(0.48, 0.98, 0.12),
        emission_strength=0.58,
    )
    m_wood_trim = make_mat("BoatWoodTrim", (0.44, 0.26, 0.12), roughness=0.68)
    m_wood_deck = make_mat("BoatWoodDeck", (0.58, 0.39, 0.20), roughness=0.75)
    m_metal = make_mat("BoatMetal", (0.28, 0.30, 0.34), roughness=0.38, metallic=0.82)
    m_brass = make_mat("BoatBrass", (0.88, 0.68, 0.22), roughness=0.32, metallic=0.75)
    m_lantern = make_mat(
        "BoatLantern",
        (1.0, 0.92, 0.62),
        roughness=0.15,
        emission=(1.0, 0.86, 0.42),
        emission_strength=2.4,
    )

    # 1. Sculpted wooden boat hull via cross-section loft along Y (-2.6 stern to +2.8 bow)
    mesh = bpy.data.meshes.new("BoatHullMesh")
    obj = bpy.data.objects.new("BoatHull", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    stations = [
        # (y_pos, half_width, keel_z, gunwale_z)
        (-2.55, 0.62, 0.22, 0.96),
        (-2.00, 0.86, 0.08, 0.92),
        (-1.10, 1.04, 0.00, 0.90),
        (0.00, 1.08, 0.00, 0.90),
        (1.10, 0.96, 0.04, 0.96),
        (1.95, 0.64, 0.16, 1.08),
        (2.55, 0.24, 0.38, 1.24),
        (2.85, 0.04, 0.62, 1.34),
    ]

    # Profile angles from port gunwale -> keel -> starboard gunwale
    profile_steps = 12
    rings = []
    for y_pos, hw, kz, gz in stations:
        ring = []
        for s in range(profile_steps + 1):
            t = s / profile_steps  # 0..1
            ang = math.pi * t  # 0 (port top) -> pi/2 (keel) -> pi (starboard top)
            x = -math.cos(ang) * hw
            # Smooth U-V hull bottom
            z = gz - (gz - kz) * (math.sin(ang) ** 0.85)
            ring.append(bm.verts.new((x, y_pos, z)))
        rings.append(ring)

    # Connect hull skin
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(profile_steps):
            bm.faces.new((r0[s], r1[s], r1[s + 1], r0[s + 1]))

    # Close stern transom
    stern_center = bm.verts.new((0.0, -2.55, 0.68))
    r_stern = rings[0]
    for s in range(profile_steps):
        bm.faces.new((r_stern[s + 1], r_stern[s], stern_center))

    # Close bow tip
    bow_center = bm.verts.new((0.0, 2.88, 1.04))
    r_bow = rings[-1]
    for s in range(profile_steps):
        bm.faces.new((r_bow[s], r_bow[s + 1], bow_center))

    bm.to_mesh(mesh)
    bm.free()

    # Give hull thickness using Solidify modifier
    solid = obj.modifiers.new(name="HullThickness", type='SOLIDIFY')
    solid.thickness = 0.09
    solid.offset = 1.0
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="HullThickness")
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(m_purple)
    obj.select_set(False)

    # 2. Bright Lime-Green Circular Spots along both sides of the purple hull!
    spot_specs = [
        # (y, z_frac, radius)
        (-1.95, 0.56, 0.16),
        (-1.35, 0.42, 0.21),
        (-0.70, 0.62, 0.15),
        (-0.10, 0.44, 0.22),
        (0.55, 0.60, 0.17),
        (1.18, 0.46, 0.19),
        (1.78, 0.58, 0.14),
        (2.22, 0.68, 0.11),
    ]

    def sample_hull_hw(y_val):
        for idx in range(len(stations) - 1):
            y0, hw0, kz0, gz0 = stations[idx]
            y1, hw1, kz1, gz1 = stations[idx + 1]
            if y0 <= y_val <= y1:
                u = (y_val - y0) / max(1e-4, y1 - y0)
                return (
                    hw0 + (hw1 - hw0) * u,
                    kz0 + (kz1 - kz0) * u,
                    gz0 + (gz1 - gz0) * u,
                )
        return (0.6, 0.2, 1.0)

    for side in (-1.0, 1.0):
        for sy, zf, sr in spot_specs:
            hw, kz, gz = sample_hull_hw(sy)
            ang = math.acos(max(-0.98, min(0.98, 0.85 * zf)))
            # Compute surface point on outer hull
            x_surf = side * hw * math.sin(ang * 0.82 + 0.42)
            z_surf = kz + (gz - kz) * zf
            nrm = Vector((side * 0.94, 0.12 if sy > 0.8 else -0.05, -0.22)).normalized()
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16,
                radius=sr,
                depth=0.07,
                location=(x_surf + nrm.x * 0.015, sy, z_surf),
            )
            sp = bpy.context.active_object
            sp.rotation_euler = nrm.to_track_quat('Z', 'Y').to_euler()
            sp.data.materials.append(m_lime)

    # 3. Wooden interior floorboards
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.1, 0.28))
    floor = bpy.context.active_object
    floor.scale = (1.35, 3.8, 0.08)
    floor.data.materials.append(m_wood_deck)

    # 4. Three wooden bench seats + bow deck cap
    benches = [(-1.75, 1.48, 0.42, 0.64), (-0.15, 1.82, 0.42, 0.64), (1.25, 1.44, 0.42, 0.66)]
    for by, bw, bd, bz in benches:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, by, bz))
        b = bpy.context.active_object
        b.scale = (bw, bd, 0.09)
        b.data.materials.append(m_wood_trim)

    # Bow triangular deck cap
    bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=0.68, depth=0.10, location=(0.0, 2.15, 0.96))
    bow_cap = bpy.context.active_object
    bow_cap.rotation_euler = (0.14, 0, math.pi / 2)
    bow_cap.data.materials.append(m_wood_trim)

    # Gunwale side trim rails
    for side in (-1.0, 1.0):
        for i in range(len(stations) - 1):
            y0, hw0, _, gz0 = stations[i]
            y1, hw1, _, gz1 = stations[i + 1]
            p0 = Vector((side * hw0, y0, gz0 + 0.03))
            p1 = Vector((side * hw1, y1, gz1 + 0.03))
            mid = (p0 + p1) * 0.5
            diff = p1 - p0
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=mid)
            rail = bpy.context.active_object
            rail.scale = (0.11, diff.length + 0.04, 0.09)
            rail.rotation_euler = diff.normalized().to_track_quat('Y', 'Z').to_euler()
            rail.data.materials.append(m_wood_trim)

    # 5. Bow mooring post & glowing bow lantern
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.075, depth=0.45, location=(0.0, 2.38, 1.22))
    cleat = bpy.context.active_object
    cleat.data.materials.append(m_brass)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.045, depth=0.95, location=(0.0, 2.58, 1.56))
    mast = bpy.context.active_object
    mast.data.materials.append(m_wood_trim)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.14, location=(0.0, 2.66, 1.98))
    lantern = bpy.context.active_object
    lantern.data.materials.append(m_lantern)

    # 6. Outboard motor / stern rudder
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -2.68, 0.92))
    motor = bpy.context.active_object
    motor.scale = (0.38, 0.42, 0.46)
    motor.data.materials.append(m_metal)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.06, depth=0.92, location=(0.0, -2.72, 0.44))
    shaft = bpy.context.active_object
    shaft.data.materials.append(m_metal)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.04, depth=0.85, location=(0.0, -2.18, 0.98))
    tiller = bpy.context.active_object
    tiller.rotation_euler = (math.pi / 2, 0, 0)
    tiller.data.materials.append(m_brass)

    ground_scene_to_zero()
    export_glb("escape_boat.glb")


def build_chain_lockbox():
    """Wooden pier bollard with locked chain box & glowing keypad."""
    reset_scene()

    m_wood = make_mat("PostWood", (0.38, 0.24, 0.13), roughness=0.78)
    m_iron = make_mat("BoxIron", (0.16, 0.19, 0.24), roughness=0.36, metallic=0.82)
    m_brass = make_mat("LockBrass", (0.90, 0.68, 0.18), roughness=0.28, metallic=0.78)
    m_screen = make_mat(
        "KeypadGlow",
        (0.14, 0.88, 0.82),
        roughness=0.18,
        emission=(0.12, 0.92, 0.84),
        emission_strength=1.4,
    )
    m_led = make_mat(
        "LockLedRed",
        (1.0, 0.28, 0.34),
        roughness=0.2,
        emission=(1.0, 0.25, 0.32),
        emission_strength=2.2,
    )

    # Sturdy timber post
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.16, depth=1.35, location=(0, 0, 0.675))
    post = bpy.context.active_object
    post.data.materials.append(m_wood)

    # Iron lockbox housing mounted at top (beveled)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 1.32))
    box = bpy.context.active_object
    box.scale = (0.48, 0.36, 0.56)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = box.modifiers.new(name="Bevel", type='BEVEL')
    bev.width = 0.035
    bev.segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    box.data.materials.append(m_iron)

    # Brass trim bezel (beveled)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.18, 1.34))
    bezel = bpy.context.active_object
    bezel.scale = (0.38, 0.05, 0.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev2 = bezel.modifiers.new(name="Bevel", type='BEVEL')
    bev2.width = 0.015
    bev2.segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    bezel.data.materials.append(m_brass)

    # Glowing keypad screen face (beveled)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.208, 1.40))
    screen = bpy.context.active_object
    screen.scale = (0.30, 0.025, 0.16)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev3 = screen.modifiers.new(name="Bevel", type='BEVEL')
    bev3.width = 0.008
    bev3.segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    screen.data.materials.append(m_screen)

    # Status LED
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.035, location=(0.12, -0.21, 1.54))
    led = bpy.context.active_object
    led.data.materials.append(m_led)

    # Heavy brass padlock shackle on side
    bpy.ops.mesh.primitive_torus_add(major_radius=0.11, minor_radius=0.026, location=(0.26, 0, 1.18))
    shackle = bpy.context.active_object
    shackle.rotation_euler = (math.pi / 2, 0, 0)
    shackle.data.materials.append(m_brass)

    ground_scene_to_zero()
    export_glb("chain_lockbox.glb")


if __name__ == "__main__":
    build_escape_boat()
    build_chain_lockbox()
