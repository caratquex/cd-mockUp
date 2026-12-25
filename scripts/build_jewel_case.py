"""
Headless Blender 5.1 CAD generator for a photorealistic standard CD Jewel Case
calibrated to Shin Sekai - PSD pixel-fit frames.pdf (1 unit = 100 mm).

Lookdev micro-anatomy edition:
  - Split crystal polystyrene into optical window panes vs beveled acrylic frames
  - 4 iconic molded half-moon booklet retaining tabs & crescent dimples
  - 38 finely pitched corrugated left spine flutes with vertical side rails
  - 12-petal spider push-button rosette with concentric stepped collar rings
  - CD stacking ring bead (Ø 34.4 mm) & 3-step chamfered outer clear rim
  - Subdivided 10x10 paper inserts with whisper-subtle 0.22 mm pillow bow
  - Crisp paper cardstock edge rim on booklet & folded edge caps on Obi strips

glTF target coordinate space (export_yup=True):
  +X = Right   (-0.710 left spine to +0.710 right opening edge)
  +Y = Up      ( 0.000 ground floor to 1.250 top, center 0.625)
  +Z = Front   (-0.052 back outer wall to +0.052 front outer face)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

OUTPUT_PATH = r"D:\CDMockUp App\public\models\jewel-case.glb"
os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)


def to_b(x: float, y: float, z: float) -> Vector:
    return Vector((x, -z, y))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name: str, color=(0.85, 0.85, 0.85, 1.0), metallic=0.0, roughness=0.4):
    mat = bpy.data.materials.new(name=name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def new_empty(name: str, location_gltf=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.05
    bpy.context.collection.objects.link(obj)
    obj.location = to_b(*location_gltf)
    if parent is not None:
        obj.parent = parent
    return obj


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    material,
    parent=None,
    location_gltf=(0.0, 0.0, 0.0),
    smooth_all=False,
    recalc_normals=True,
):
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth_all:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    obj.location = to_b(*location_gltf)
    if parent is not None:
        obj.parent = parent
    return obj


def add_box(bm: bmesh.types.BMesh, x0, x1, y0, y1, z0, z1, bevel=0.0, segs=1):
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    cz = (z0 + z1) * 0.5
    sx = abs(x1 - x0)
    sy = abs(y1 - y0)
    sz = abs(z1 - z0)
    mat = Matrix.Translation(to_b(cx, cy, cz)) @ Matrix.Diagonal((sx, sz, sy, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0.0:
        vert_set = set(ret["verts"])
        edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            segments=segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    return ret["verts"]


def add_cylinder_z(bm: bmesh.types.BMesh, cx, cy, z0, z1, radius, segments=24):
    cz = (z0 + z1) * 0.5
    depth = abs(z1 - z0)
    rot = Matrix.Rotation(math.radians(90.0), 4, "X")
    mat = Matrix.Translation(to_b(cx, cy, cz)) @ rot
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
        matrix=mat,
    )


def add_cylinder_y(bm: bmesh.types.BMesh, cx, y0, y1, cz, radius, segments=20):
    cy = (y0 + y1) * 0.5
    depth = abs(y1 - y0)
    mat = Matrix.Translation(to_b(cx, cy, cz))
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
        matrix=mat,
    )


def add_half_moon_tab(bm: bmesh.types.BMesh, cx, y_edge, z0, z1, radius, flip_y=1.0, segs=18):
    """Molded half-moon booklet retaining tab curving inward from top/bottom flange."""
    top = []
    bot = []
    for i in range(segs + 1):
        t = i / segs
        ang = math.pi * t  # 0 .. pi
        x = cx + math.cos(ang) * radius
        y = y_edge + flip_y * math.sin(ang) * (radius * 0.62)
        top.append(bm.verts.new(to_b(x, y, z1)))
        bot.append(bm.verts.new(to_b(x, y, z0)))
    # Top and bottom caps
    bm.faces.new(top if flip_y > 0 else list(reversed(top)))
    bm.faces.new(list(reversed(bot)) if flip_y > 0 else bot)
    # Curved side wall
    for i in range(segs):
        if flip_y > 0:
            bm.faces.new([bot[i], bot[i + 1], top[i + 1], top[i]])
        else:
            bm.faces.new([bot[i + 1], bot[i], top[i], top[i + 1]])
    # Straight back edge
    if flip_y > 0:
        bm.faces.new([bot[-1], bot[0], top[0], top[-1]])
    else:
        bm.faces.new([bot[0], bot[-1], top[-1], top[0]])


def add_ring_z(bm: bmesh.types.BMesh, cx, cy, r_in, r_out, z0, z1, segs=64):
    top_in, top_out, bot_in, bot_out = [], [], [], []
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        top_in.append(bm.verts.new(to_b(cx + ca * r_in, cy + sa * r_in, z1)))
        top_out.append(bm.verts.new(to_b(cx + ca * r_out, cy + sa * r_out, z1)))
        bot_in.append(bm.verts.new(to_b(cx + ca * r_in, cy + sa * r_in, z0)))
        bot_out.append(bm.verts.new(to_b(cx + ca * r_out, cy + sa * r_out, z0)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new([top_in[i], top_out[i], top_out[j], top_in[j]])
        bm.faces.new([bot_in[j], bot_out[j], bot_out[i], bot_in[i]])
        bm.faces.new([bot_in[i], top_in[i], top_in[j], bot_in[j]])
        bm.faces.new([top_out[i], bot_out[i], bot_out[j], top_out[j]])


def build_subdivided_paper_quad(
    name: str,
    x0,
    x1,
    y0,
    y1,
    z_base,
    u0,
    u1,
    normal_sign,
    bow_amp,
    material,
    parent=None,
    nx=10,
    ny=10,
):
    """Build a 10x10 subdivided paper sheet with a whisper-subtle organic pillow bow."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    grid = []
    for iy in range(ny + 1):
        ty = iy / ny
        y = y0 + (y1 - y0) * ty
        sy = math.sin(math.pi * ty)
        row = []
        for ix in range(nx + 1):
            tx = ix / nx
            x = x0 + (x1 - x0) * tx
            sx = math.sin(math.pi * tx)
            z = z_base + normal_sign * bow_amp * sx * sy
            v = bm.verts.new(to_b(x, y, z))
            u = u0 + (u1 - u0) * tx
            row.append((v, u, ty))
        grid.append(row)

    for iy in range(ny):
        for ix in range(nx):
            a = grid[iy][ix]
            b = grid[iy][ix + 1]
            c = grid[iy + 1][ix + 1]
            d = grid[iy + 1][ix]
            if normal_sign > 0:
                verts = [a, b, c, d]
            else:
                verts = [b, a, d, c]
            face = bm.faces.new([item[0] for item in verts])
            face.smooth = True
            for loop, item in zip(face.loops, verts):
                loop[uv_layer].uv = (item[1], item[2])

    return finalize_mesh(name, bm, material, parent=parent, smooth_all=True, recalc_normals=False)


def build_strip_mesh(name: str, profile_xz_u, y0, y1, material, parent=None, smooth=True, reverse_winding=False):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ring_bot = []
    ring_top = []
    for x, z, _u in profile_xz_u:
        ring_bot.append(bm.verts.new(to_b(x, y0, z)))
        ring_top.append(bm.verts.new(to_b(x, y1, z)))

    for i in range(len(profile_xz_u) - 1):
        u0 = profile_xz_u[i][2]
        u1 = profile_xz_u[i + 1][2]
        v0b, v1b = ring_bot[i], ring_bot[i + 1]
        v0t, v1t = ring_top[i], ring_top[i + 1]
        if not reverse_winding:
            face = bm.faces.new([v0b, v1b, v1t, v0t])
            uvs = [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]
        else:
            face = bm.faces.new([v1b, v0b, v0t, v1t])
            uvs = [(u1, 0.0), (u0, 0.0), (u0, 1.0), (u1, 1.0)]
        for loop, uv in zip(face.loops, uvs):
            loop[uv_layer].uv = uv
        face.smooth = smooth

    return finalize_mesh(name, bm, material, parent=parent, smooth_all=smooth, recalc_normals=False)


def arc_points(cx, cz, r, a_start_deg, a_end_deg, u_start, u_end, steps=4):
    pts = []
    for s in range(steps + 1):
        t = s / steps
        ang = math.radians(a_start_deg + (a_end_deg - a_start_deg) * t)
        x = cx + math.cos(ang) * r
        z = cz + math.sin(ang) * r
        u = u_start + (u_end - u_start) * t
        pts.append((x, z, u))
    return pts


def build_annulus_plane(name: str, r_in, r_out, z, normal_sign, material, parent=None, segs=128, uv_diameter=1.20):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ring_in = []
    ring_out = []
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        ring_in.append(bm.verts.new(to_b(ca * r_in, sa * r_in, z)))
        ring_out.append(bm.verts.new(to_b(ca * r_out, sa * r_out, z)))

    for i in range(segs):
        j = (i + 1) % segs
        if normal_sign > 0:
            verts = [ring_in[i], ring_out[i], ring_out[j], ring_in[j]]
        else:
            verts = [ring_in[j], ring_out[j], ring_out[i], ring_in[i]]
        face = bm.faces.new(verts)
        face.smooth = True
        for loop in face.loops:
            gx = loop.vert.co.x
            gy = loop.vert.co.z
            u = 0.5 + gx / uv_diameter
            v = 0.5 + gy / uv_diameter
            loop[uv_layer].uv = (u, v)

    return finalize_mesh(name, bm, material, parent=parent, smooth_all=True, recalc_normals=False)


def build_base_case(parent, mat_pane, mat_frame):
    # 1. Optical flat rear window pane (zero milky edges, crisp Fresnel sheen)
    bm_pane = bmesh.new()
    add_box(bm_pane, -0.695, 0.695, 0.016, 1.234, -0.052, -0.039, bevel=0.001, segs=1)
    finalize_mesh("base_case_pane", bm_pane, mat_pane, parent=parent, smooth_all=False, recalc_normals=True)

    # 2. Beveled perimeter acrylic frame, hinge sockets, cylindrical pins & corner ribs
    bm_f = bmesh.new()
    # Top / Bottom / Left / Right outer walls
    add_box(bm_f, -0.710, 0.710, 1.234, 1.250, -0.052, 0.035, bevel=0.0032, segs=2)
    add_box(bm_f, -0.710, 0.710, 0.000, 0.016, -0.052, 0.035, bevel=0.0032, segs=2)
    add_box(bm_f, -0.710, -0.695, 0.014, 1.236, -0.052, 0.035, bevel=0.0030, segs=2)
    add_box(bm_f, 0.695, 0.710, 0.014, 1.236, -0.052, 0.035, bevel=0.0030, segs=2)

    # Stepped inner perimeter lip framing rear inlay
    add_box(bm_f, -0.696, 0.696, 1.224, 1.235, -0.044, -0.034, bevel=0.001, segs=1)
    add_box(bm_f, -0.696, 0.696, 0.015, 0.026, -0.044, -0.034, bevel=0.001, segs=1)

    # Molded top-left and bottom-left hinge ear sockets & eyelet bosses
    add_box(bm_f, -0.698, -0.602, 0.014, 0.037, -0.006, 0.036, bevel=0.002, segs=2)
    add_box(bm_f, -0.698, -0.602, 1.213, 1.236, -0.006, 0.036, bevel=0.002, segs=2)
    for cy in (0.035, 1.215):
        add_cylinder_y(bm_f, -0.642, cy - 0.010, cy + 0.010, 0.022, 0.0085, segments=20)
        add_cylinder_y(bm_f, -0.642, cy - 0.016, cy + 0.016, 0.022, 0.005, segments=16)

    # Right-edge molded detent snap ribs + subtle corner gussets
    add_box(bm_f, 0.646, 0.696, 0.016, 0.031, 0.018, 0.036, bevel=0.0012, segs=1)
    add_box(bm_f, 0.646, 0.696, 1.219, 1.234, 0.018, 0.036, bevel=0.0012, segs=1)
    add_box(bm_f, 0.686, 0.696, 0.44, 0.81, 0.026, 0.035, bevel=0.001, segs=1)

    finalize_mesh("base_case_frame", bm_f, mat_frame, parent=parent, smooth_all=False, recalc_normals=True)


def build_back_and_tray_inserts(parent, mat_back, mat_tray_in):
    y0, y1 = 0.0375, 1.2125
    xr, xl = 0.690, -0.690
    zf, zb = 0.0235, -0.0365
    r = 0.004

    outer_profile = [(xr, zf, 0.0)]
    outer_profile.extend(arc_points(xr - r, zb + r, r, 0.0, -90.0, 0.0385, 0.0415, steps=4))
    outer_profile.extend(arc_points(xl + r, zb + r, r, -90.0, -180.0, 0.9585, 0.9615, steps=4))
    outer_profile.append((xl, zf, 1.0))
    build_strip_mesh("back_inlay", outer_profile, y0, y1, mat_back, parent=parent, smooth=True, reverse_winding=False)

    xli, xri = -0.687, 0.687
    zbi, zfi = -0.0335, 0.0235
    ri = 0.003

    inner_profile = [(xli, zfi, 0.0)]
    inner_profile.extend(arc_points(xli + ri, zbi + ri, ri, 180.0, 270.0, 0.0385, 0.0415, steps=4))
    inner_profile.extend(arc_points(xri - ri, zbi + ri, ri, -90.0, 0.0, 0.9585, 0.9615, steps=4))
    inner_profile.append((xri, zfi, 1.0))
    build_strip_mesh("tray_insert", inner_profile, y0, y1, mat_tray_in, parent=parent, smooth=True, reverse_winding=False)


def build_cd_tray(parent, mat_tray):
    """Authentic 38-rib corrugated tray with tray-bounded floor & 12-petal spider rosette."""
    bm = bmesh.new()
    well_cx, well_cy = 0.085, 0.625
    well_r = 0.604
    tray_x0, tray_x1 = -0.686, 0.686
    tray_y0, tray_y1 = 0.038, 1.212
    deck_z_bot, deck_z_top = -0.022, 0.024
    floor_z_bot, floor_z_top = -0.031, -0.022

    # 1. Left spine base & thin side framing rails
    add_box(bm, tray_x0, -0.525, tray_y0, tray_y1, floor_z_bot, 0.020, bevel=0.0018, segs=1)
    add_box(bm, -0.686, -0.671, tray_y0, tray_y1, 0.019, 0.0295, bevel=0.001, segs=1)
    add_box(bm, -0.539, -0.525, tray_y0, tray_y1, 0.019, 0.0295, bevel=0.001, segs=1)

    # 38 finely pitched horizontal injection-molded flutes across left spine
    rib_count = 38
    rib_y0, rib_y1 = 0.055, 1.195
    pitch = (rib_y1 - rib_y0) / rib_count
    for i in range(rib_count):
        ry = rib_y0 + i * pitch
        add_box(bm, -0.671, -0.539, ry, ry + pitch * 0.54, 0.019, 0.029, bevel=0.0007, segs=1)

    # 2. Tray-bounded floor (strictly inside back_inlay bounds!)
    add_box(bm, -0.525, tray_x1 - 0.002, tray_y0 + 0.002, tray_y1 - 0.002, floor_z_bot, floor_z_top)

    # 3. Outer deck frame with circular disc well hole & smooth crescent finger cutouts
    segs = 96
    ring_top_in, ring_bot_in, outer_top, outer_bot = [], [], [], []
    deck_x0, deck_x1, deck_y0, deck_y1 = -0.525, tray_x1, tray_y0, tray_y1

    def ray_to_rect(dx, dy):
        tx = (deck_x1 - well_cx) / dx if dx > 1e-6 else ((deck_x0 - well_cx) / dx if dx < -1e-6 else float("inf"))
        ty = (deck_y1 - well_cy) / dy if dy > 1e-6 else ((deck_y0 - well_cy) / dy if dy < -1e-6 else float("inf"))
        t = min(tx, ty)
        return well_cx + dx * t, well_cy + dy * t

    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        deg = (math.degrees(a) + 360.0) % 360.0
        r_local = well_r
        if abs(deg - 42.0) < 14.0:
            r_local += 0.056 * math.cos(math.radians((deg - 42.0) / 14.0 * 90.0))
        elif abs(deg - 318.0) < 14.0:
            r_local += 0.056 * math.cos(math.radians((deg - 318.0) / 14.0 * 90.0))

        ix = max(deck_x0 + 0.003, min(deck_x1 - 0.003, well_cx + ca * r_local))
        iy = max(deck_y0 + 0.003, min(deck_y1 - 0.003, well_cy + sa * r_local))
        ox, oy = ray_to_rect(ca, sa)

        ring_top_in.append(bm.verts.new(to_b(ix, iy, deck_z_top)))
        ring_bot_in.append(bm.verts.new(to_b(ix, iy, deck_z_bot)))
        outer_top.append(bm.verts.new(to_b(ox, oy, deck_z_top)))
        outer_bot.append(bm.verts.new(to_b(ox, oy, deck_z_bot)))

    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new([ring_top_in[i], outer_top[i], outer_top[j], ring_top_in[j]])
        bm.faces.new([ring_bot_in[j], outer_bot[j], outer_bot[i], ring_bot_in[i]])
        bm.faces.new([ring_bot_in[i], ring_top_in[i], ring_top_in[j], ring_bot_in[j]])
        bm.faces.new([outer_top[i], outer_bot[i], outer_bot[j], outer_top[j]])

    # 4. Concentric stepped collar rings on the well floor
    add_ring_z(bm, well_cx, well_cy, 0.095, 0.128, floor_z_top - 0.001, floor_z_top + 0.006, segs=48)
    add_ring_z(bm, well_cx, well_cy, 0.145, 0.158, floor_z_top - 0.001, floor_z_top + 0.0035, segs=48)
    # Recessed push-button center boss
    add_ring_z(bm, well_cx, well_cy, 0.014, 0.036, floor_z_top - 0.001, 0.009, segs=32)

    # 5. Authentic 12-petal spider rosette flex-prongs around Ø 15 mm
    teeth = 12
    for i in range(teeth):
        a = (2.0 * math.pi * i) / teeth
        da = 0.115
        r_in = 0.036
        r_out = 0.074
        z_base = floor_z_top - 0.001
        z_tip = 0.019
        ca0, sa0 = math.cos(a - da), math.sin(a - da)
        ca1, sa1 = math.cos(a + da), math.sin(a + da)
        r_tip_out = 0.079
        vs = [
            bm.verts.new(to_b(well_cx + ca0 * r_in, well_cy + sa0 * r_in, z_base)),
            bm.verts.new(to_b(well_cx + ca0 * r_out, well_cy + sa0 * r_out, z_base)),
            bm.verts.new(to_b(well_cx + ca1 * r_out, well_cy + sa1 * r_out, z_base)),
            bm.verts.new(to_b(well_cx + ca1 * r_in, well_cy + sa1 * r_in, z_base)),
            bm.verts.new(to_b(well_cx + ca0 * (r_in + 0.010), well_cy + sa0 * (r_in + 0.010), z_tip)),
            bm.verts.new(to_b(well_cx + ca0 * r_tip_out, well_cy + sa0 * r_tip_out, z_tip - 0.005)),
            bm.verts.new(to_b(well_cx + ca1 * r_tip_out, well_cy + sa1 * r_tip_out, z_tip - 0.005)),
            bm.verts.new(to_b(well_cx + ca1 * (r_in + 0.010), well_cy + sa1 * (r_in + 0.010), z_tip)),
        ]
        bm.faces.new([vs[0], vs[3], vs[2], vs[1]])
        bm.faces.new([vs[4], vs[5], vs[6], vs[7]])
        bm.faces.new([vs[0], vs[1], vs[5], vs[4]])
        bm.faces.new([vs[1], vs[2], vs[6], vs[5]])
        bm.faces.new([vs[2], vs[3], vs[7], vs[6]])
        bm.faces.new([vs[3], vs[0], vs[4], vs[7]])

    return finalize_mesh("cd_tray", bm, mat_tray, parent=parent, smooth_all=False, recalc_normals=True)


def build_disc(parent, mat_hub, mat_clamp, mat_label, mat_under):
    disc_group = new_empty("disc_group", (0.085, 0.625, -0.008), parent=parent)
    segs = 128

    # 1. Clear polycarbonate inner hub (Ø 15..32 mm) + chamfered outer clear rim (Ø 118..120 mm)
    bm_hub = bmesh.new()
    add_ring_z(bm_hub, 0.0, 0.0, 0.075, 0.160, -0.006, 0.006, segs=segs)
    # 3-step chamfered outer edge catching realistic polycarbonate rim glints
    add_ring_z(bm_hub, 0.0, 0.0, 0.590, 0.5985, -0.006, 0.006, segs=segs)
    add_ring_z(bm_hub, 0.0, 0.0, 0.598, 0.6005, -0.0042, 0.0042, segs=segs)
    finalize_mesh("cd_disc_hub_clear", bm_hub, mat_hub, parent=disc_group, smooth_all=True, recalc_normals=True)

    # 2. Mirror aluminum clamping ring (Ø 32..42 mm)
    build_annulus_plane("cd_disc_clamp_ring", 0.160, 0.210, 0.0062, +1, mat_clamp, parent=disc_group, segs=segs)

    # 3. Fine molded stacking ring bead at r = 0.172 (Ø 34.4 mm)
    bm_stack = bmesh.new()
    add_ring_z(bm_stack, 0.0, 0.0, 0.1695, 0.1745, 0.0061, 0.0086, segs=segs)
    finalize_mesh("cd_disc_stack_ring", bm_stack, mat_clamp, parent=disc_group, smooth_all=True, recalc_normals=True)

    # 4. Printable label zone (Ø 42..118 mm) — planar square UVs across Ø 120 mm
    build_annulus_plane("cd_disc_label", 0.210, 0.590, 0.0064, +1, mat_label, parent=disc_group, segs=segs, uv_diameter=1.20)

    # 5. Optical diffraction data underside (Ø 32..118.4 mm)
    build_annulus_plane("cd_disc_underside", 0.160, 0.592, -0.0062, -1, mat_under, parent=disc_group, segs=segs, uv_diameter=1.20)

    return disc_group


def build_lid_and_booklet(parent, mat_pane, mat_frame, mat_front, mat_inside, mat_booklet, mat_paper_edge):
    hx, hy, hz = -0.642, 0.625, 0.022
    lid_pivot = new_empty("lid_pivot", (hx, hy, hz), parent=parent)

    lx0, lx1 = -0.710 - hx, 0.710 - hx
    ly0, ly1 = 0.000 - hy, 1.250 - hy
    lz_in, lz_out = 0.0365 - hz, 0.052 - hz

    # 1. Optical flat front lid pane (flush inside beveled acrylic frame!)
    bm_pane = bmesh.new()
    add_box(bm_pane, lx0 + 0.014, lx1 - 0.014, ly0 + 0.014, ly1 - 0.014, lz_in, lz_out, bevel=0.0012, segs=1)
    finalize_mesh("front_lid_pane", bm_pane, mat_pane, parent=lid_pivot, smooth_all=False, recalc_normals=True)

    # 2. Molded acrylic lid perimeter frame, hinge arms, thumb notch & 4 half-moon retaining tabs
    bm_f = bmesh.new()
    fz0 = 0.017 - hz
    # Outer wrap-around perimeter rails
    add_box(bm_f, lx0, lx1, ly1 - 0.016, ly1, fz0, lz_out, bevel=0.0032, segs=2)
    add_box(bm_f, lx0, lx1, ly0, ly0 + 0.016, fz0, lz_out, bevel=0.0032, segs=2)
    add_box(bm_f, lx1 - 0.016, lx1, ly0 + 0.014, ly1 - 0.014, fz0, lz_out, bevel=0.0030, segs=2)
    add_box(bm_f, lx0, lx0 + 0.014, ly0 + 0.014, ly1 - 0.014, 0.025 - hz, lz_out, bevel=0.0022, segs=2)

    # Dual stepped thumb-grip notch ridge along right outer opening edge
    add_box(bm_f, lx1 - 0.003, lx1 + 0.0045, -0.155, 0.155, lz_in - 0.007, lz_out - 0.0035, bevel=0.0012, segs=1)
    add_box(bm_f, lx1 - 0.002, lx1 + 0.0025, -0.115, 0.115, lz_in - 0.011, lz_in - 0.006, bevel=0.0008, segs=1)

    # Top and bottom hinge arms engaging base hinge pins
    add_box(bm_f, -0.058, 0.026, ly1 - 0.017, ly1 - 0.002, -0.010, lz_out - 0.002, bevel=0.002, segs=1)
    add_box(bm_f, -0.058, 0.026, ly0 + 0.002, ly0 + 0.017, -0.010, lz_out - 0.002, bevel=0.002, segs=1)

    # 4 iconic molded half-moon booklet retaining tabs & subtle crescent dimple bumps
    tab_z0, tab_z1 = 0.025 - hz, 0.030 - hz
    for tx_w in (-0.34, 0.42):
        tx = tx_w - hx
        # Top half-moon tab + outer crescent bevel
        add_half_moon_tab(bm_f, tx, ly1 - 0.015, tab_z0, tab_z1, 0.044, flip_y=-1.0, segs=18)
        add_cylinder_z(bm_f, tx, ly1 - 0.043, 0.028 - hz, 0.037 - hz, 0.016, segments=18)
        # Bottom half-moon tab + outer crescent bevel
        add_half_moon_tab(bm_f, tx, ly0 + 0.015, tab_z0, tab_z1, 0.044, flip_y=+1.0, segs=18)
        add_cylinder_z(bm_f, tx, ly0 + 0.043, 0.028 - hz, 0.037 - hz, 0.016, segments=18)

    finalize_mesh("front_lid_frame", bm_f, mat_frame, parent=lid_pivot, smooth_all=False, recalc_normals=True)

    # Booklet slide group centered on booklet position (world x=0.085, y=0.625, z=0.0315)
    bw, bh = 1.210, 1.195
    hw, hh = bw * 0.5, bh * 0.5
    booklet_slide_group = new_empty("booklet_slide_group", (0.085 - hx, 0.0, 0.0315 - hz), parent=lid_pivot)

    # Subtle 10x10 subdivided paper inserts with 0.22 mm pillow bow!
    # Back leaf: front_inside (facing -Z) — u: 1->0 across -hw..+hw so lid open reads left->right!
    build_subdivided_paper_quad(
        "front_inside", -hw, +hw, -hh, +hh, -0.0018, 1.0, 0.0, -1.0, 0.0016, mat_inside, parent=booklet_slide_group
    )
    # P3 right inner page (facing +Z) — u: 0.5..1.0 across -hw..+hw
    build_subdivided_paper_quad(
        "booklet_inner_right", -hw, +hw, -hh, +hh, -0.0005, 0.5, 1.0, +1.0, 0.0012, mat_booklet, parent=booklet_slide_group
    )

    # Crisp paper cardstock edge rim around booklet back leaf
    bm_edge = bmesh.new()
    add_box(bm_edge, +hw - 0.002, +hw + 0.001, -hh, +hh, -0.0022, 0.0016)
    add_box(bm_edge, -hw, +hw, +hh - 0.002, +hh + 0.001, -0.0022, 0.0016)
    add_box(bm_edge, -hw, +hw, -hh - 0.001, -hh + 0.002, -0.0022, 0.0016)
    finalize_mesh("booklet_edges", bm_edge, mat_paper_edge, parent=booklet_slide_group, smooth_all=False, recalc_normals=True)

    # Fold pivot along the booklet's LEFT spine edge (-hw, 0, +0.0005)
    booklet_fold_pivot = new_empty("booklet_fold_pivot", (-hw, 0.0, 0.0005), parent=booklet_slide_group)

    # Front cover P1 (facing +Z) — subtle organic pillow bow catches silky softbox sweeps!
    build_subdivided_paper_quad(
        "front_cover", 0.0, bw, -hh, +hh, +0.0013, 0.0, 1.0, +1.0, 0.0022, mat_front, parent=booklet_fold_pivot
    )
    # P2 left inner page (facing -Z) — u: 0.5 at fold (0) .. 0.0 at outer edge (bw)
    build_subdivided_paper_quad(
        "booklet_inner_left", 0.0, bw, -hh, +hh, 0.0000, 0.5, 0.0, -1.0, 0.0012, mat_booklet, parent=booklet_fold_pivot
    )

    return lid_pivot


def build_obi_variants(parent, mat_obi, mat_obi_inner):
    obi_group = new_empty("obi_group", (0.0, 0.0, 0.0), parent=parent)
    variants = [
        ("obi_15_105_15", 0.150, 0.105, 0.150),
        ("obi_15_105_30", 0.150, 0.105, 0.300),
        ("obi_30_105_30", 0.300, 0.105, 0.300),
    ]
    y0, y1 = 0.025, 1.225
    x_spine = -0.7135
    z_back, z_front = -0.0550, 0.0550
    r = 0.0032
    off = 0.0028  # crisp ~0.28 mm visible cardstock thickness!

    for name, back_w, spine_w, front_w in variants:
        total_w = back_w + spine_w + front_w
        u_back_end = back_w / total_w
        u_spine_end = (back_w + spine_w) / total_w

        prof = [(x_spine + back_w, z_back, 0.0)]
        prof.extend(arc_points(x_spine + r, z_back + r, r, -90.0, -180.0, u_back_end - 0.012, u_back_end + 0.012, steps=4))
        prof.extend(arc_points(x_spine + r, z_front - r, r, 180.0, 90.0, u_spine_end - 0.012, u_spine_end + 0.012, steps=4))
        prof.append((x_spine + front_w, z_front, 1.0))
        build_strip_mesh(name, prof, y0, y1, mat_obi, parent=obi_group, smooth=True, reverse_winding=False)

        ri = max(0.001, r - off * 0.5)
        prof_in = [(x_spine + back_w, z_back + off, 0.0)]
        prof_in.extend(arc_points(x_spine + off + ri, z_back + off + ri, ri, -90.0, -180.0, u_back_end - 0.012, u_back_end + 0.012, steps=4))
        prof_in.extend(arc_points(x_spine + off + ri, z_front - off - ri, ri, 180.0, 90.0, u_spine_end - 0.012, u_spine_end + 0.012, steps=4))
        prof_in.append((x_spine + front_w, z_front - off, 1.0))
        build_strip_mesh(f"{name}_inner", prof_in, y0, y1, mat_obi_inner, parent=obi_group, smooth=True, reverse_winding=True)

    return obi_group


def main():
    clear_scene()
    mat_pane = make_material("PolystyrenePane", (1.0, 1.0, 1.0, 1.0), 0.0, 0.025)
    mat_frame = make_material("PolystyreneFrame", (0.85, 0.90, 0.95, 1.0), 0.05, 0.04)
    mat_tray = make_material("Tray", (0.90, 0.92, 0.96, 1.0), 0.0, 0.12)
    mat_hub = make_material("DiscHubClear", (0.92, 0.95, 0.99, 1.0), 0.04, 0.05)
    mat_clamp = make_material("DiscClampAlu", (0.92, 0.94, 0.96, 1.0), 1.0, 0.09)
    mat_label = make_material("DiscLabel", (0.94, 0.94, 0.92, 1.0), 0.04, 0.30)
    mat_under = make_material("DiscUnderside", (0.88, 0.91, 0.95, 1.0), 0.98, 0.11)
    mat_paper_front = make_material("FrontCover", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_paper_inside = make_material("FrontInside", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_paper_booklet = make_material("BookletInner", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_paper_back = make_material("BackInlay", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_paper_tray = make_material("TrayInsert", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_paper_edge = make_material("PaperEdge", (0.92, 0.91, 0.88, 1.0), 0.0, 0.88)
    mat_obi = make_material("ObiOuter", (0.95, 0.94, 0.92, 1.0), 0.0, 0.42)
    mat_obi_inner = make_material("ObiInner", (0.93, 0.92, 0.89, 1.0), 0.0, 0.86)

    case_root = new_empty("case_root", (0.0, 0.0, 0.0))
    build_base_case(case_root, mat_pane, mat_frame)
    build_back_and_tray_inserts(case_root, mat_paper_back, mat_paper_tray)
    build_cd_tray(case_root, mat_tray)
    build_disc(case_root, mat_hub, mat_clamp, mat_label, mat_under)
    build_lid_and_booklet(
        case_root,
        mat_pane,
        mat_frame,
        mat_paper_front,
        mat_paper_inside,
        mat_paper_booklet,
        mat_paper_edge,
    )
    build_obi_variants(case_root, mat_obi, mat_obi_inner)

    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_apply=True,
        export_draco_mesh_compression_enable=False,
    )
    print(f"Exported {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)} bytes)")


if __name__ == "__main__":
    main()
