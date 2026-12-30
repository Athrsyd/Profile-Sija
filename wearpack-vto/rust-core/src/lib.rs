//! Wearpack VTO Core Engine (Rust -> WebAssembly)
//!
//! Zero-dependency procedural 3D garment mesh generator, dual-frame biomechanical
//! pose rig, real-time Verlet cloth elasticity solver, and analytical normal
//! computer designed for mobile WebGL / React Three Fiber with zero-copy buffers.

use std::cell::UnsafeCell;

// ============================================================================
// Constants & Garment Topology Dimensions
// ============================================================================

const TORSO_COLS: usize = 25; // 24 horizontal panels per side (center col = 12)
const TORSO_ROWS: usize = 31; // 30 vertical rows from waistband to shoulder
const SLEEVE_SEGS: usize = 21; // 20 angular segments around sleeve
const SLEEVE_RINGS: usize = 11; // shoulder cap -> bicep -> cuff + inner cuff return
const COLLAR_SEGS: usize = 29; // around actual torso neckline opening
const COLLAR_PROF: usize = 5; // tucked seam -> stand -> crest -> leaf mid -> leaf edge

const CANONICAL_SHOULDER_SPAN: f32 = 0.42;
const CANONICAL_TORSO_LEN: f32 = 0.56;
const CANONICAL_Y_MIN: f32 = -0.34;
const CANONICAL_Y_MAX: f32 = 0.32;

// ============================================================================
// Compact Linear Algebra Helpers
// ============================================================================

#[derive(Clone, Copy, Debug, Default)]
#[repr(C)]
struct Vec3 {
    x: f32,
    y: f32,
    z: f32,
}

impl Vec3 {
    #[inline]
    const fn new(x: f32, y: f32, z: f32) -> Self {
        Self { x, y, z }
    }

    #[inline]
    fn add(self, o: Self) -> Self {
        Self::new(self.x + o.x, self.y + o.y, self.z + o.z)
    }

    #[inline]
    fn sub(self, o: Self) -> Self {
        Self::new(self.x - o.x, self.y - o.y, self.z - o.z)
    }

    #[inline]
    fn scale(self, s: f32) -> Self {
        Self::new(self.x * s, self.y * s, self.z * s)
    }

    #[inline]
    fn dot(self, o: Self) -> f32 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }

    #[inline]
    fn cross(self, o: Self) -> Self {
        Self::new(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }

    #[inline]
    fn len_sq(self) -> f32 {
        self.dot(self)
    }

    #[inline]
    fn len(self) -> f32 {
        self.len_sq().sqrt()
    }

    #[inline]
    fn normalized_or(self, fallback: Self) -> Self {
        let l = self.len();
        if l > 1e-6 {
            self.scale(1.0 / l)
        } else {
            fallback
        }
    }

    #[inline]
    fn lerp(self, o: Self, t: f32) -> Self {
        self.add(o.sub(self).scale(t))
    }
}

#[derive(Clone, Copy, Debug)]
struct Mat3 {
    c0: Vec3,
    c1: Vec3,
    c2: Vec3,
}

impl Mat3 {
    #[inline]
    fn mul_vec(self, v: Vec3) -> Vec3 {
        self.c0
            .scale(v.x)
            .add(self.c1.scale(v.y))
            .add(self.c2.scale(v.z))
    }

    #[inline]
    fn orthonormal_from_xy(x_raw: Vec3, y_raw: Vec3) -> Self {
        let y = y_raw.normalized_or(Vec3::new(0.0, 1.0, 0.0));
        let z = x_raw.cross(y).normalized_or(Vec3::new(0.0, 0.0, 1.0));
        let x = y.cross(z).normalized_or(Vec3::new(1.0, 0.0, 0.0));
        Self { c0: x, c1: y, c2: z }
    }

    #[inline]
    fn blend_orthonormal(a: Self, b: Self, t: f32) -> Self {
        let x = a.c0.lerp(b.c0, t);
        let y = a.c1.lerp(b.c1, t);
        Self::orthonormal_from_xy(x, y)
    }
}

#[inline]
fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[inline]
fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

// ============================================================================
// Skinning Weights, Cloth Springs & Surface-Bound Relief Attachments
// ============================================================================

#[derive(Clone, Copy)]
struct SkinData {
    rest: Vec3,
    pin_stiffness: f32,
    torso_t: f32,
    arm_l_w: f32,
    arm_r_w: f32,
    arm_local: Vec3,
    is_cloth_sim: bool,
    collidable: bool,
}

#[derive(Clone, Copy)]
struct SpringEdge {
    a: u32,
    b: u32,
    rest_len: f32,
    compliance: f32,
}

#[derive(Clone, Copy)]
struct AttachedVertex {
    vert_idx: u32,
    anchor_center: u32,
    anchor_u0: u32,
    anchor_u1: u32,
    anchor_v0: u32,
    anchor_v1: u32,
    local_offset: Vec3,
}

#[derive(Clone, Copy, Debug)]
pub struct PoseInput {
    pub ls: [f32; 3],
    pub rs: [f32; 3],
    pub le: [f32; 3],
    pub re: [f32; 3],
    pub lh: [f32; 3],
    pub rh: [f32; 3],
}

impl Default for PoseInput {
    fn default() -> Self {
        Self {
            ls: [0.21, 0.25, 0.0],
            rs: [-0.21, 0.25, 0.0],
            le: [0.35, 0.02, 0.02],
            re: [-0.35, 0.02, 0.02],
            lh: [0.14, -0.31, 0.0],
            rh: [-0.14, -0.31, 0.0],
        }
    }
}

pub struct WearpackEngine {
    positions: Vec<f32>,
    normals: Vec<f32>,
    uvs: Vec<f32>,
    indices: Vec<u32>,

    prev_pos: Vec<Vec3>,
    target_pos: Vec<Vec3>,
    skin: Vec<SkinData>,
    springs: Vec<SpringEdge>,
    attachments: Vec<AttachedVertex>,

    smoothed_pose: PoseInput,
    prev_shoulder_mid: Vec3,
    sim_time: f32,
    scale_x: f32,
    scale_y: f32,
    scale_z: f32,
    vertex_count: usize,

    front_start: usize,
    back_start: usize,
    sleeve_l_start: usize,
    sleeve_r_start: usize,
}

impl WearpackEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            positions: Vec::with_capacity(3400 * 3),
            normals: Vec::with_capacity(3400 * 3),
            uvs: Vec::with_capacity(3400 * 2),
            indices: Vec::with_capacity(6000 * 3),
            prev_pos: Vec::with_capacity(3400),
            target_pos: Vec::with_capacity(3400),
            skin: Vec::with_capacity(3400),
            springs: Vec::with_capacity(11000),
            attachments: Vec::with_capacity(900),
            smoothed_pose: PoseInput::default(),
            prev_shoulder_mid: Vec3::new(0.0, 0.25, 0.0),
            sim_time: 0.0,
            scale_x: 1.0,
            scale_y: 1.0,
            scale_z: 1.0,
            vertex_count: 0,
            front_start: 0,
            back_start: 0,
            sleeve_l_start: 0,
            sleeve_r_start: 0,
        };

        engine.build_wearpack_topology();
        engine.step(0.016, 0.25, 0.72);
        engine
    }

    #[inline]
    fn push_vertex(&mut self, pos: Vec3, uv: [f32; 2], skin: SkinData) -> u32 {
        let idx = self.vertex_count as u32;
        self.positions.push(pos.x);
        self.positions.push(pos.y);
        self.positions.push(pos.z);
        self.normals.push(0.0);
        self.normals.push(0.0);
        self.normals.push(1.0);
        self.uvs.push(uv[0]);
        self.uvs.push(uv[1]);
        self.prev_pos.push(pos);
        self.target_pos.push(pos);
        self.skin.push(skin);
        self.vertex_count += 1;
        idx
    }

    #[inline]
    fn push_tri(&mut self, a: u32, b: u32, c: u32) {
        self.indices.push(a);
        self.indices.push(b);
        self.indices.push(c);
    }

    #[inline]
    fn add_spring(&mut self, a: u32, b: u32, compliance: f32) {
        let pa = self.skin[a as usize].rest;
        let pb = self.skin[b as usize].rest;
        let d = pa.sub(pb).len();
        if d > 1e-5 {
            self.springs.push(SpringEdge {
                a,
                b,
                rest_len: d,
                compliance,
            });
        }
    }

    #[inline]
    fn front_idx(&self, ix: usize, iy: usize) -> u32 {
        (self.front_start + iy * TORSO_COLS + ix) as u32
    }

    #[inline]
    fn back_idx(&self, ix: usize, iy: usize) -> u32 {
        (self.back_start + iy * TORSO_COLS + ix) as u32
    }

    #[inline]
    fn sleeve_idx(&self, is_left: bool, seg: usize, ring: usize) -> u32 {
        let base = if is_left {
            self.sleeve_l_start
        } else {
            self.sleeve_r_start
        };
        (base + ring * SLEEVE_SEGS + seg) as u32
    }

    fn torso_dimensions(v_t: f32) -> (f32, f32) {
        let waist_dip = (-((v_t - 0.30) / 0.22).powi(2)).exp();
        let chest_expand = smoothstep(0.32, 0.78, v_t);
        let shoulder_taper = smoothstep(0.84, 1.0, v_t);

        let rx = 0.202 - 0.018 * waist_dip + 0.020 * chest_expand - 0.026 * shoulder_taper;
        let rz = 0.110 - 0.012 * waist_dip + 0.015 * chest_expand - 0.026 * shoulder_taper;
        (rx, rz)
    }

    fn build_wearpack_topology(&mut self) {
        self.build_torso_panels();
        self.build_hem_and_shoulder_bridges();
        self.build_sleeve(true);
        self.build_sleeve(false);
        self.build_welded_collar();
        self.compute_normals();
        self.build_relief_details();
        self.compute_normals();
    }

    fn build_torso_panels(&mut self) {
        // --------------------------------------------------------------------
        // 1. FRONT TORSO PANEL: ix=0 (-X Right) -> ix=last (+X Left)
        //    Horizontal UV uses cumulative curve arc-length,
        //    Vertical UV uses actual pos.y so V-neck cutout never warps chest seams!
        // --------------------------------------------------------------------
        self.front_start = self.vertex_count;
        for iy in 0..TORSO_ROWS {
            let v_t = iy as f32 / (TORSO_ROWS - 1) as f32;
            let base_y = CANONICAL_Y_MIN + v_t * (CANONICAL_Y_MAX - CANONICAL_Y_MIN);
            let (rx, rz) = Self::torso_dimensions(v_t);

            let mut row_pos = [Vec3::default(); TORSO_COLS];
            let mut row_s = [0.0_f32; TORSO_COLS];
            let mut cum_arc = [0.0_f32; TORSO_COLS];

            for ix in 0..TORSO_COLS {
                let u_idx = ix as f32 / (TORSO_COLS - 1) as f32;
                let s = (u_idx - 0.5) * 2.0; // -1 (right -X) .. +1 (left +X)
                row_s[ix] = s;
                let phi = s * std::f32::consts::FRAC_PI_2;

                let sin_p = phi.sin();
                let cos_p = phi.cos().max(0.0);
                let x = rx * sin_p.signum() * sin_p.abs().powf(0.84);
                let mut z = rz * cos_p.powf(0.72);

                let chest_band = (-((v_t - 0.67) / 0.17).powi(2)).exp();
                let pec_bump = (-((s.abs() - 0.36) / 0.24).powi(2)).exp();
                z += 0.010 * chest_band * pec_bump;

                let placket_ridge =
                    (-(s / 0.065).powi(2)).exp() * (1.0 - smoothstep(0.78, 0.92, v_t));
                z += 0.0035 * placket_ridge;

                // Subtle tailored V-neck collar opening (not overly deep so back collar stays tucked)
                let neck_width = smoothstep(0.80, 1.0, v_t);
                let center_prox = (-(s / 0.25).powi(2)).exp();
                let shoulder_slope = smoothstep(0.82, 1.0, v_t) * s.abs().powf(1.4);
                let y = base_y - 0.056 * neck_width * center_prox - 0.030 * shoulder_slope;

                let pos = Vec3::new(x, y, z);
                row_pos[ix] = pos;
                if ix > 0 {
                    let dx = pos.x - row_pos[ix - 1].x;
                    let dz = pos.z - row_pos[ix - 1].z;
                    cum_arc[ix] = cum_arc[ix - 1] + (dx * dx + dz * dz).sqrt();
                }
            }

            let total_arc = cum_arc[TORSO_COLS - 1].max(1e-5);
            for ix in 0..TORSO_COLS {
                let pos = row_pos[ix];
                let s = row_s[ix];
                let u_arc = cum_arc[ix] / total_arc;
                let v_y = clamp((pos.y - CANONICAL_Y_MIN) / (CANONICAL_Y_MAX - CANONICAL_Y_MIN), 0.0, 1.0);

                let pin = 0.28 + 0.56 * smoothstep(0.55, 0.96, v_t) + 0.08 * (1.0 - s.abs());
                let shoulder_cap = smoothstep(0.68, 0.94, v_t) * smoothstep(0.72, 1.0, s.abs());
                let arm_l_w = if s > 0.0 { 0.22 * shoulder_cap } else { 0.0 };
                let arm_r_w = if s < 0.0 { 0.22 * shoulder_cap } else { 0.0 };
                let arm_pivot = Vec3::new(if s > 0.0 { 0.195 } else { -0.195 }, 0.24, 0.0);

                let uv = [0.03 + 0.44 * u_arc, 0.03 + 0.64 * v_y];

                self.push_vertex(
                    pos,
                    uv,
                    SkinData {
                        rest: pos,
                        pin_stiffness: clamp(pin, 0.24, 0.90),
                        torso_t: smoothstep(0.08, 0.85, v_t),
                        arm_l_w,
                        arm_r_w,
                        arm_local: pos.sub(arm_pivot),
                        is_cloth_sim: true,
                        collidable: true,
                    },
                );
            }
        }

        for iy in 0..(TORSO_ROWS - 1) {
            for ix in 0..(TORSO_COLS - 1) {
                let v00 = self.front_idx(ix, iy);
                let v10 = self.front_idx(ix + 1, iy);
                let v11 = self.front_idx(ix + 1, iy + 1);
                let v01 = self.front_idx(ix, iy + 1);
                self.push_tri(v00, v10, v11);
                self.push_tri(v00, v11, v01);

                self.add_spring(v00, v10, 0.94);
                self.add_spring(v00, v01, 0.95);
                self.add_spring(v00, v11, 0.68);
                self.add_spring(v10, v01, 0.68);
            }
            let e0 = self.front_idx(TORSO_COLS - 1, iy);
            let e1 = self.front_idx(TORSO_COLS - 1, iy + 1);
            self.add_spring(e0, e1, 0.95);
        }

        // --------------------------------------------------------------------
        // 2. BACK TORSO PANEL: ix=0 (+X Left) -> ix=last (-X Right)
        // --------------------------------------------------------------------
        self.back_start = self.vertex_count;
        for iy in 0..TORSO_ROWS {
            let v_t = iy as f32 / (TORSO_ROWS - 1) as f32;
            let base_y = CANONICAL_Y_MIN + v_t * (CANONICAL_Y_MAX - CANONICAL_Y_MIN);
            let (rx, rz) = Self::torso_dimensions(v_t);

            let mut row_pos = [Vec3::default(); TORSO_COLS];
            let mut row_s = [0.0_f32; TORSO_COLS];
            let mut cum_arc = [0.0_f32; TORSO_COLS];

            for ix in 0..TORSO_COLS {
                let u_idx = ix as f32 / (TORSO_COLS - 1) as f32;
                let s = 1.0 - u_idx * 2.0; // +1 (left +X) .. -1 (right -X)
                row_s[ix] = s;
                let phi = s * std::f32::consts::FRAC_PI_2;

                let sin_p = phi.sin();
                let cos_p = phi.cos().max(0.0);
                let x = rx * sin_p.signum() * sin_p.abs().powf(0.84);
                let mut z = -rz * cos_p.powf(0.75);

                let spine_dip = (-(s / 0.16).powi(2)).exp() * smoothstep(0.18, 0.85, v_t);
                z += 0.007 * spine_dip;

                let scapula_bump = (-((s.abs() - 0.42) / 0.22).powi(2)).exp()
                    * (-((v_t - 0.78) / 0.16).powi(2)).exp();
                z -= 0.007 * scapula_bump;

                // Vertical back action pleats from waistband to yoke seam
                let pleat_y = smoothstep(0.10, 0.15, v_t) * (1.0 - smoothstep(0.74, 0.78, v_t));
                let pleat_groove = (-((s.abs() - 0.46) / 0.045).powi(2)).exp();
                let pleat_ridge = (-((s.abs() - 0.51) / 0.040).powi(2)).exp();
                z += 0.006 * pleat_y * pleat_groove - 0.0035 * pleat_y * pleat_ridge;

                let back_neck = smoothstep(0.88, 1.0, v_t) * (-(s / 0.25).powi(2)).exp();
                let shoulder_slope = smoothstep(0.82, 1.0, v_t) * s.abs().powf(1.4);
                let y = base_y - 0.016 * back_neck - 0.030 * shoulder_slope;

                let pos = Vec3::new(x, y, z);
                row_pos[ix] = pos;
                if ix > 0 {
                    let dx = pos.x - row_pos[ix - 1].x;
                    let dz = pos.z - row_pos[ix - 1].z;
                    cum_arc[ix] = cum_arc[ix - 1] + (dx * dx + dz * dz).sqrt();
                }
            }

            let total_arc = cum_arc[TORSO_COLS - 1].max(1e-5);
            for ix in 0..TORSO_COLS {
                let pos = row_pos[ix];
                let s = row_s[ix];
                let u_arc = cum_arc[ix] / total_arc;
                let v_y = clamp((pos.y - CANONICAL_Y_MIN) / (CANONICAL_Y_MAX - CANONICAL_Y_MIN), 0.0, 1.0);

                let pin = 0.28 + 0.58 * smoothstep(0.58, 0.96, v_t);
                let shoulder_cap = smoothstep(0.68, 0.94, v_t) * smoothstep(0.72, 1.0, s.abs());
                let arm_l_w = if s > 0.0 { 0.22 * shoulder_cap } else { 0.0 };
                let arm_r_w = if s < 0.0 { 0.22 * shoulder_cap } else { 0.0 };
                let arm_pivot = Vec3::new(if s > 0.0 { 0.195 } else { -0.195 }, 0.24, 0.0);

                let uv = [0.53 + 0.44 * u_arc, 0.03 + 0.64 * v_y];

                self.push_vertex(
                    pos,
                    uv,
                    SkinData {
                        rest: pos,
                        pin_stiffness: clamp(pin, 0.24, 0.90),
                        torso_t: smoothstep(0.08, 0.85, v_t),
                        arm_l_w,
                        arm_r_w,
                        arm_local: pos.sub(arm_pivot),
                        is_cloth_sim: true,
                        collidable: true,
                    },
                );
            }
        }

        for iy in 0..(TORSO_ROWS - 1) {
            for ix in 0..(TORSO_COLS - 1) {
                let v00 = self.back_idx(ix, iy);
                let v10 = self.back_idx(ix + 1, iy);
                let v11 = self.back_idx(ix + 1, iy + 1);
                let v01 = self.back_idx(ix, iy + 1);
                self.push_tri(v00, v10, v11);
                self.push_tri(v00, v11, v01);

                self.add_spring(v00, v10, 0.94);
                self.add_spring(v00, v01, 0.95);
                self.add_spring(v00, v11, 0.68);
                self.add_spring(v10, v01, 0.68);
            }
            let e0 = self.back_idx(TORSO_COLS - 1, iy);
            let e1 = self.back_idx(TORSO_COLS - 1, iy + 1);
            self.add_spring(e0, e1, 0.95);
        }

        // Stitch left & right side seams tightly
        for iy in 0..TORSO_ROWS {
            let fl = self.front_idx(TORSO_COLS - 1, iy);
            let bl = self.back_idx(0, iy);
            self.add_spring(fl, bl, 0.99);

            let fr = self.front_idx(0, iy);
            let br = self.back_idx(TORSO_COLS - 1, iy);
            self.add_spring(fr, br, 0.99);
        }
    }

    fn build_hem_and_shoulder_bridges(&mut self) {
        // Bottom hem inner return (Solid Safety Orange patch [0.69, 0.91])
        let mut front_inner = Vec::with_capacity(TORSO_COLS);
        for ix in 0..TORSO_COLS {
            let outer_idx = self.front_idx(ix, 0) as usize;
            let p = self.skin[outer_idx].rest;
            let inner = Vec3::new(p.x * 0.94, p.y + 0.014, p.z - 0.014);
            let idx = self.push_vertex(
                inner,
                [0.69, 0.91],
                SkinData {
                    rest: inner,
                    pin_stiffness: self.skin[outer_idx].pin_stiffness,
                    torso_t: 0.0,
                    arm_l_w: 0.0,
                    arm_r_w: 0.0,
                    arm_local: Vec3::default(),
                    is_cloth_sim: true,
                    collidable: false,
                },
            );
            front_inner.push(idx);
            self.add_spring(outer_idx as u32, idx, 0.95);
        }
        for ix in 0..(TORSO_COLS - 1) {
            let o0 = self.front_idx(ix, 0);
            let o1 = self.front_idx(ix + 1, 0);
            let i0 = front_inner[ix];
            let i1 = front_inner[ix + 1];
            self.push_tri(o0, i0, i1);
            self.push_tri(o0, i1, o1);
        }

        let mut back_inner = Vec::with_capacity(TORSO_COLS);
        for ix in 0..TORSO_COLS {
            let outer_idx = self.back_idx(ix, 0) as usize;
            let p = self.skin[outer_idx].rest;
            let inner = Vec3::new(p.x * 0.94, p.y + 0.014, p.z + 0.014);
            let idx = self.push_vertex(
                inner,
                [0.69, 0.91],
                SkinData {
                    rest: inner,
                    pin_stiffness: self.skin[outer_idx].pin_stiffness,
                    torso_t: 0.0,
                    arm_l_w: 0.0,
                    arm_r_w: 0.0,
                    arm_local: Vec3::default(),
                    is_cloth_sim: true,
                    collidable: false,
                },
            );
            back_inner.push(idx);
            self.add_spring(outer_idx as u32, idx, 0.95);
        }
        for ix in 0..(TORSO_COLS - 1) {
            let o0 = self.back_idx(ix, 0);
            let o1 = self.back_idx(ix + 1, 0);
            let i0 = back_inner[ix];
            let i1 = back_inner[ix + 1];
            self.push_tri(o0, i0, i1);
            self.push_tri(o0, i1, o1);
        }

        // Shoulder Top Bridges using isolated Solid Sky Blue UV [0.69, 0.77]
        let sky_uv = [0.69, 0.77];
        for side_left in [false, true] {
            let cols_range: Vec<usize> = if side_left {
                (16..TORSO_COLS).collect()
            } else {
                (0..=8).collect()
            };
            let mut f_dup = Vec::with_capacity(cols_range.len());
            let mut b_dup = Vec::with_capacity(cols_range.len());

            for &ix in &cols_range {
                let fi = self.front_idx(ix, TORSO_ROWS - 1) as usize;
                let bi = self.back_idx(TORSO_COLS - 1 - ix, TORSO_ROWS - 1) as usize;

                let df = self.push_vertex(self.skin[fi].rest, sky_uv, self.skin[fi]);
                let db = self.push_vertex(self.skin[bi].rest, sky_uv, self.skin[bi]);
                self.add_spring(fi as u32, df, 0.99);
                self.add_spring(bi as u32, db, 0.99);
                self.add_spring(df, db, 0.99);
                f_dup.push(df);
                b_dup.push(db);
            }

            for k in 0..(cols_range.len() - 1) {
                self.push_tri(f_dup[k], f_dup[k + 1], b_dup[k + 1]);
                self.push_tri(f_dup[k], b_dup[k + 1], b_dup[k]);
            }
        }
    }

    fn build_sleeve(&mut self, is_left: bool) {
        let sign = if is_left { 1.0 } else { -1.0 };
        // Seat sleeve pivot right at the outer torso armhole edge (no 5cm deep torso penetration!)
        let pivot = Vec3::new(sign * 0.195, 0.240, 0.0);
        let dir = Vec3::new(sign * 0.62, -0.78, 0.06).normalized_or(Vec3::new(sign, -0.5, 0.0));
        let up_world = Vec3::new(0.0, 1.0, 0.0);
        let b2 = up_world.cross(dir).normalized_or(Vec3::new(0.0, 0.0, sign));
        let b1 = dir.cross(b2).normalized_or(Vec3::new(0.0, 1.0, 0.0));

        let start = self.vertex_count;
        if is_left {
            self.sleeve_l_start = start;
        } else {
            self.sleeve_r_start = start;
        }

        let sleeve_len = 0.215;
        for r in 0..SLEEVE_RINGS {
            let is_return_lip = r == SLEEVE_RINGS - 1;
            let s_len = if is_return_lip {
                0.93
            } else {
                r as f32 / (SLEEVE_RINGS - 2) as f32
            };

            let rad_scale = if is_return_lip { 0.87 } else { 1.0 - 0.14 * s_len };
            let r_vert = 0.088 * rad_scale;
            let r_depth = 0.080 * rad_scale;

            for seg in 0..SLEEVE_SEGS {
                let th_norm = seg as f32 / (SLEEVE_SEGS - 1) as f32;
                let theta = th_norm * std::f32::consts::TAU;
                let c = theta.cos();
                let s = theta.sin();

                let cap_offset = (1.0 - s_len) * (-0.016 * c + 0.006);
                let axial_dist = (s_len * sleeve_len + cap_offset).max(-0.008);

                let mut pen_relief = 0.0;
                if is_left && !is_return_lip {
                    let ang_dist = if theta > std::f32::consts::PI {
                        std::f32::consts::TAU - theta
                    } else {
                        theta
                    };
                    let strip_theta = 1.0 - smoothstep(0.16, 0.26, ang_dist);
                    let strip_len =
                        smoothstep(0.18, 0.24, s_len) * (1.0 - smoothstep(0.74, 0.80, s_len));
                    pen_relief = 0.0032 * strip_theta * strip_len;
                }

                let radial = b1
                    .scale((r_vert + pen_relief) * c)
                    .add(b2.scale((r_depth + pen_relief) * s));
                let pos = pivot.add(dir.scale(axial_dist)).add(radial);

                let arm_w = smoothstep(0.0, 0.32, s_len);
                let pin = 0.78 - 0.42 * s_len;

                let uv = if is_return_lip {
                    [0.69, 0.91]
                } else if is_left {
                    [0.03 + 0.26 * th_norm, 0.97 - 0.24 * s_len]
                } else {
                    [0.33 + 0.26 * th_norm, 0.97 - 0.24 * s_len]
                };

                self.push_vertex(
                    pos,
                    uv,
                    SkinData {
                        rest: pos,
                        pin_stiffness: clamp(pin, 0.28, 0.86),
                        torso_t: 0.92,
                        arm_l_w: if is_left { arm_w } else { 0.0 },
                        arm_r_w: if !is_left { arm_w } else { 0.0 },
                        arm_local: pos.sub(pivot),
                        is_cloth_sim: true,
                        collidable: !is_return_lip,
                    },
                );
            }
        }

        for r in 0..(SLEEVE_RINGS - 1) {
            for seg in 0..(SLEEVE_SEGS - 1) {
                let v00 = self.sleeve_idx(is_left, seg, r);
                let v01 = self.sleeve_idx(is_left, seg + 1, r);
                let v11 = self.sleeve_idx(is_left, seg + 1, r + 1);
                let v10 = self.sleeve_idx(is_left, seg, r + 1);
                self.push_tri(v00, v01, v11);
                self.push_tri(v00, v11, v10);

                self.add_spring(v00, v01, 0.92);
                self.add_spring(v00, v10, 0.94);
                self.add_spring(v00, v11, 0.65);
            }
        }

        for r in 0..SLEEVE_RINGS {
            let a = self.sleeve_idx(is_left, 0, r);
            let b = self.sleeve_idx(is_left, SLEEVE_SEGS - 1, r);
            self.add_spring(a, b, 0.99);
        }
    }

    /// Builds the 2-piece Safety Orange collar directly WELDED to the real torso neckline ring!
    /// Eliminates floating collar gap and folds the outer lapel cleanly over the upper blue chest/back.
    fn build_welded_collar(&mut self) {
        let mut neck_verts: Vec<u32> = Vec::with_capacity(20);
        // Front right side of V-neck (ix 11 down to 8, leaving clean center collar V-notch)
        for ix in (8..=11).rev() {
            neck_verts.push(self.front_idx(ix, TORSO_ROWS - 1));
        }
        // Back neck curve (wearer's right ix=16 -> back center 12 -> wearer's left ix=8)
        for ix in (8..=16).rev() {
            neck_verts.push(self.back_idx(ix, TORSO_ROWS - 1));
        }
        // Front left side of V-neck (ix 16 down to 13)
        for ix in (13..=16).rev() {
            neck_verts.push(self.front_idx(ix, TORSO_ROWS - 1));
        }

        let start = self.vertex_count;
        let neck_count = neck_verts.len();

        for seg in 0..COLLAR_SEGS {
            let t = seg as f32 / (COLLAR_SEGS - 1) as f32; // 0 (right front) .. 0.5 (back) .. 1 (left front)
            let f_pos = t * (neck_count - 1) as f32;
            let idx0 = (f_pos.floor() as usize).min(neck_count - 2);
            let frac = f_pos - idx0 as f32;

            let v0 = self.skin[neck_verts[idx0] as usize].rest;
            let v1 = self.skin[neck_verts[idx0 + 1] as usize].rest;
            let mut base_p = v0.lerp(v1, frac);

            // Round out the shoulder ridge transitions between front(8)->back(16) and back(8)->front(16)
            if (v0.z > 0.0 && v1.z < 0.0) || (v0.z < 0.0 && v1.z > 0.0) {
                base_p.y += 0.012 * (1.0 - (frac - 0.5).abs() * 2.0);
            }

            let out_dir = Vec3::new(base_p.x, 0.0, base_p.z)
                .normalized_or(Vec3::new(0.0, 0.0, -1.0));
            let frontness = smoothstep(0.0, 1.0, (t - 0.5).abs() * 2.0);
            let side_sign = if t < 0.5 { -1.0_f32 } else { 1.0_f32 };

            // Spread leaf hugs chest in front (flared outward ±X instead of jutting forward +Z)
            let leaf_dir = Vec3::new(
                out_dir.x + side_sign * 0.42 * frontness,
                0.0,
                out_dir.z * (1.0 - 0.58 * frontness),
            )
            .normalized_or(out_dir);

            let stand_h = 0.025 - 0.013 * frontness;
            let leaf_out = 0.024 + 0.010 * frontness;
            let leaf_drop = 0.022 + 0.014 * frontness;

            let pts = [
                base_p.add(Vec3::new(0.0, -0.004, 0.0)).sub(out_dir.scale(0.002)),
                base_p.add(Vec3::new(0.0, stand_h * 0.85, 0.0)).sub(out_dir.scale(0.003)),
                base_p.add(Vec3::new(0.0, stand_h, 0.0)).add(leaf_dir.scale(0.008)),
                base_p.add(Vec3::new(0.0, stand_h - leaf_drop * 0.55, 0.0)).add(leaf_dir.scale(leaf_out * 0.72)),
                base_p.add(Vec3::new(0.0, stand_h - leaf_drop, 0.0)).add(leaf_dir.scale(leaf_out)),
            ];

            let mut base_vert = 0u32;
            for p_idx in 0..COLLAR_PROF {
                let pos = pts[p_idx];
                let uv = [0.65 + 0.08 * t, 0.87 + 0.08 * (p_idx as f32 / 4.0)];
                let v_idx = self.push_vertex(
                    pos,
                    uv,
                    SkinData {
                        rest: pos,
                        pin_stiffness: if p_idx <= 2 { 0.92 } else { 0.76 },
                        torso_t: 1.0,
                        arm_l_w: 0.0,
                        arm_r_w: 0.0,
                        arm_local: Vec3::default(),
                        is_cloth_sim: true,
                        collidable: false,
                    },
                );
                if p_idx == 0 {
                    base_vert = v_idx;
                }
            }
            // Weld collar ring 0 tightly to the nearest torso neckline vertices
            self.add_spring(base_vert, neck_verts[idx0], 0.99);
            self.add_spring(base_vert, neck_verts[idx0 + 1], 0.99);
        }

        for seg in 0..(COLLAR_SEGS - 1) {
            for p_idx in 0..(COLLAR_PROF - 1) {
                let v00 = (start + seg * COLLAR_PROF + p_idx) as u32;
                let v10 = (start + (seg + 1) * COLLAR_PROF + p_idx) as u32;
                let v11 = (start + (seg + 1) * COLLAR_PROF + (p_idx + 1)) as u32;
                let v01 = (start + seg * COLLAR_PROF + (p_idx + 1)) as u32;
                self.push_tri(v00, v10, v11);
                self.push_tri(v00, v11, v01);

                self.add_spring(v00, v10, 0.94);
                self.add_spring(v00, v01, 0.96);
            }
        }
    }

    fn find_nearest_anchor(
        &self,
        start_idx: usize,
        count: usize,
        target: Vec3,
        cols: usize,
    ) -> (u32, u32, u32, u32, u32, Vec3) {
        let mut best_i = start_idx;
        let mut best_d2 = f32::MAX;
        for i in start_idx..(start_idx + count) {
            let d2 = self.skin[i].rest.sub(target).len_sq();
            if d2 < best_d2 {
                best_d2 = d2;
                best_i = i;
            }
        }

        let local_idx = best_i - start_idx;
        let col = local_idx % cols;

        let (u0, u1) = if col + 1 < cols {
            (best_i, best_i + 1)
        } else {
            (best_i.saturating_sub(1), best_i)
        };
        let (v0, v1) = if best_i + cols < start_idx + count {
            (best_i, best_i + cols)
        } else {
            (best_i.saturating_sub(cols), best_i)
        };

        let p0 = self.skin[best_i].rest;
        let pu = self.skin[u1]
            .rest
            .sub(self.skin[u0].rest)
            .normalized_or(Vec3::new(1.0, 0.0, 0.0));
        let pv = self.skin[v1]
            .rest
            .sub(self.skin[v0].rest)
            .normalized_or(Vec3::new(0.0, 1.0, 0.0));
        let pn = pu.cross(pv).normalized_or(Vec3::new(0.0, 0.0, 1.0));

        let rel = target.sub(p0);
        let local_offset = Vec3::new(rel.dot(pu), rel.dot(pv), rel.dot(pn));
        (best_i as u32, u0 as u32, u1 as u32, v0 as u32, v1 as u32, local_offset)
    }

    fn sample_front_surface(&self, ix_f: f32, iy_f: f32) -> (Vec3, Vec3) {
        let x0 = clamp(ix_f.floor(), 0.0, (TORSO_COLS - 2) as f32) as usize;
        let y0 = clamp(iy_f.floor(), 0.0, (TORSO_ROWS - 2) as f32) as usize;
        let tx = clamp(ix_f - x0 as f32, 0.0, 1.0);
        let ty = clamp(iy_f - y0 as f32, 0.0, 1.0);

        let i00 = self.front_idx(x0, y0) as usize;
        let i10 = self.front_idx(x0 + 1, y0) as usize;
        let i01 = self.front_idx(x0, y0 + 1) as usize;
        let i11 = self.front_idx(x0 + 1, y0 + 1) as usize;

        let p_bot = self.skin[i00].rest.lerp(self.skin[i10].rest, tx);
        let p_top = self.skin[i01].rest.lerp(self.skin[i11].rest, tx);
        let pos = p_bot.lerp(p_top, ty);

        let n_of = |idx: usize| -> Vec3 {
            let k = idx * 3;
            Vec3::new(self.normals[k], self.normals[k + 1], self.normals[k + 2])
        };
        let n_bot = n_of(i00).lerp(n_of(i10), tx);
        let n_top = n_of(i01).lerp(n_of(i11), tx);
        let norm = n_bot.lerp(n_top, ty).normalized_or(Vec3::new(0.0, 0.0, 1.0));
        (pos, norm)
    }

    /// Emits a subdivided 5x5 (or 5x3) surface-conforming curved 3D patch with clean side walls
    /// tucked slightly into the shirt surface -> zero sag, zero corner clipping!
    #[allow(clippy::too_many_arguments)]
    fn add_curved_grid_patch(
        &mut self,
        ix_center: f32,
        iy_center: f32,
        ix_half: f32,
        iy_half: f32,
        depth: f32,
        chamfer_bottom: f32,
        uv_min: [f32; 2],
        uv_max: [f32; 2],
        nx: usize,
        ny: usize,
    ) {
        let front_count = TORSO_ROWS * TORSO_COLS;
        let mut front_grid = vec![0u32; nx * ny];
        let mut back_grid = vec![0u32; nx * ny];

        for iy in 0..ny {
            let lv = (iy as f32 / (ny - 1) as f32) * 2.0 - 1.0; // -1 (bottom) .. +1 (top)
            // Taper width slightly at the bottom row (chamfered corners)
            let row_w_scale = if iy == 0 && chamfer_bottom > 0.0 {
                1.0 - chamfer_bottom
            } else {
                1.0
            };

            for ix in 0..nx {
                let lu_raw = (ix as f32 / (nx - 1) as f32) * 2.0 - 1.0;
                let lu = lu_raw * row_w_scale;
                let gx = ix_center + lu * ix_half;
                let gy = iy_center + lv * iy_half;
                let (s_pos, s_norm) = self.sample_front_surface(gx, gy);

                let p_front = s_pos.add(s_norm.scale(depth));
                let un = (lu + 1.0) * 0.5;
                let vn = (lv + 1.0) * 0.5;
                let uv = [
                    uv_min[0] + un * (uv_max[0] - uv_min[0]),
                    uv_min[1] + vn * (uv_max[1] - uv_min[1]),
                ];

                let (ac, u0, u1, v0, v1, off) =
                    self.find_nearest_anchor(self.front_start, front_count, p_front, TORSO_COLS);
                let vf = self.push_vertex(
                    p_front,
                    uv,
                    SkinData {
                        rest: p_front,
                        pin_stiffness: 1.0,
                        torso_t: 0.5,
                        arm_l_w: 0.0,
                        arm_r_w: 0.0,
                        arm_local: Vec3::default(),
                        is_cloth_sim: false,
                        collidable: false,
                    },
                );
                self.attachments.push(AttachedVertex {
                    vert_idx: vf,
                    anchor_center: ac,
                    anchor_u0: u0,
                    anchor_u1: u1,
                    anchor_v0: v0,
                    anchor_v1: v1,
                    local_offset: off,
                });
                front_grid[iy * nx + ix] = vf;

                // Only boundary vertices need a back skirt tucked -0.8mm into the cloth
                let is_edge = ix == 0 || ix == nx - 1 || iy == 0 || iy == ny - 1;
                if is_edge {
                    let p_back = s_pos.sub(s_norm.scale(0.0008));
                    let (ac_b, u0_b, u1_b, v0_b, v1_b, off_b) =
                        self.find_nearest_anchor(self.front_start, front_count, p_back, TORSO_COLS);
                    let vb = self.push_vertex(
                        p_back,
                        [0.69, 0.91],
                        SkinData {
                            rest: p_back,
                            pin_stiffness: 1.0,
                            torso_t: 0.5,
                            arm_l_w: 0.0,
                            arm_r_w: 0.0,
                            arm_local: Vec3::default(),
                            is_cloth_sim: false,
                            collidable: false,
                        },
                    );
                    self.attachments.push(AttachedVertex {
                        vert_idx: vb,
                        anchor_center: ac_b,
                        anchor_u0: u0_b,
                        anchor_u1: u1_b,
                        anchor_v0: v0_b,
                        anchor_v1: v1_b,
                        local_offset: off_b,
                    });
                    back_grid[iy * nx + ix] = vb;
                }
            }
        }

        // Front curved surface quads (CCW outward)
        for iy in 0..(ny - 1) {
            for ix in 0..(nx - 1) {
                let v00 = front_grid[iy * nx + ix];
                let v10 = front_grid[iy * nx + (ix + 1)];
                let v11 = front_grid[(iy + 1) * nx + (ix + 1)];
                let v01 = front_grid[(iy + 1) * nx + ix];
                self.push_tri(v00, v10, v11);
                self.push_tri(v00, v11, v01);
            }
        }

        // 4 perimeter side walls connecting front_grid border -> back_grid border
        // Bottom edge (iy = 0, ix = 0..nx-1)
        for ix in 0..(nx - 1) {
            let f0 = front_grid[ix];
            let f1 = front_grid[ix + 1];
            let b0 = back_grid[ix];
            let b1 = back_grid[ix + 1];
            self.push_tri(b0, b1, f1);
            self.push_tri(b0, f1, f0);
        }
        // Top edge (iy = ny-1)
        for ix in 0..(nx - 1) {
            let row = (ny - 1) * nx;
            let f0 = front_grid[row + ix];
            let f1 = front_grid[row + ix + 1];
            let b0 = back_grid[row + ix];
            let b1 = back_grid[row + ix + 1];
            self.push_tri(f0, f1, b1);
            self.push_tri(f0, b1, b0);
        }
        // Left edge (ix = 0)
        for iy in 0..(ny - 1) {
            let f0 = front_grid[iy * nx];
            let f1 = front_grid[(iy + 1) * nx];
            let b0 = back_grid[iy * nx];
            let b1 = back_grid[(iy + 1) * nx];
            self.push_tri(b0, f0, f1);
            self.push_tri(b0, f1, b1);
        }
        // Right edge (ix = nx-1)
        for iy in 0..(ny - 1) {
            let f0 = front_grid[iy * nx + (nx - 1)];
            let f1 = front_grid[(iy + 1) * nx + (nx - 1)];
            let b0 = back_grid[iy * nx + (nx - 1)];
            let b1 = back_grid[(iy + 1) * nx + (nx - 1)];
            self.push_tri(f0, b0, b1);
            self.push_tri(f0, b1, f1);
        }
    }

    fn add_attached_button(
        &mut self,
        panel_start: usize,
        panel_count: usize,
        panel_cols: usize,
        pos_on_cloth: Vec3,
        outward_dir: Vec3,
        radius: f32,
        thickness: f32,
    ) {
        let (ac, u0, u1, v0, v1, base_off) =
            self.find_nearest_anchor(panel_start, panel_count, pos_on_cloth, panel_cols);
        let uv_c = [0.93, 0.91];
        let uv_r = 0.031;

        let p_top_center = pos_on_cloth.add(outward_dir.scale(thickness));
        let top_center = self.push_vertex(
            p_top_center,
            uv_c,
            SkinData {
                rest: p_top_center,
                pin_stiffness: 1.0,
                torso_t: 0.5,
                arm_l_w: 0.0,
                arm_r_w: 0.0,
                arm_local: Vec3::default(),
                is_cloth_sim: false,
                collidable: false,
            },
        );
        self.attachments.push(AttachedVertex {
            vert_idx: top_center,
            anchor_center: ac,
            anchor_u0: u0,
            anchor_u1: u1,
            anchor_v0: v0,
            anchor_v1: v1,
            local_offset: Vec3::new(base_off.x, base_off.y, base_off.z + thickness),
        });

        let ref_up = if outward_dir.y.abs() > 0.9 {
            Vec3::new(0.0, 0.0, 1.0)
        } else {
            Vec3::new(0.0, 1.0, 0.0)
        };
        let t_x = ref_up
            .cross(outward_dir)
            .normalized_or(Vec3::new(1.0, 0.0, 0.0));
        let t_y = outward_dir
            .cross(t_x)
            .normalized_or(Vec3::new(0.0, 1.0, 0.0));

        const SIDES: usize = 8;
        let mut top_ring = [0u32; SIDES];
        let mut bot_ring = [0u32; SIDES];

        for i in 0..SIDES {
            let ang = (i as f32 / SIDES as f32) * std::f32::consts::TAU;
            let (s, c) = ang.sin_cos();
            let rad_vec = t_x.scale(c * radius).add(t_y.scale(s * radius));
            let p_top = p_top_center.add(rad_vec);
            let p_bot = pos_on_cloth.add(rad_vec.scale(1.04));

            let uv = [uv_c[0] + uv_r * c, uv_c[1] + uv_r * s];
            let vt = self.push_vertex(
                p_top,
                uv,
                SkinData {
                    rest: p_top,
                    pin_stiffness: 1.0,
                    torso_t: 0.5,
                    arm_l_w: 0.0,
                    arm_r_w: 0.0,
                    arm_local: Vec3::default(),
                    is_cloth_sim: false,
                    collidable: false,
                },
            );
            self.attachments.push(AttachedVertex {
                vert_idx: vt,
                anchor_center: ac,
                anchor_u0: u0,
                anchor_u1: u1,
                anchor_v0: v0,
                anchor_v1: v1,
                local_offset: Vec3::new(
                    base_off.x + c * radius,
                    base_off.y + s * radius,
                    base_off.z + thickness,
                ),
            });
            top_ring[i] = vt;

            let vb = self.push_vertex(
                p_bot,
                [0.69, 0.91],
                SkinData {
                    rest: p_bot,
                    pin_stiffness: 1.0,
                    torso_t: 0.5,
                    arm_l_w: 0.0,
                    arm_r_w: 0.0,
                    arm_local: Vec3::default(),
                    is_cloth_sim: false,
                    collidable: false,
                },
            );
            self.attachments.push(AttachedVertex {
                vert_idx: vb,
                anchor_center: ac,
                anchor_u0: u0,
                anchor_u1: u1,
                anchor_v0: v0,
                anchor_v1: v1,
                local_offset: Vec3::new(
                    base_off.x + c * radius * 1.04,
                    base_off.y + s * radius * 1.04,
                    base_off.z,
                ),
            });
            bot_ring[i] = vb;
        }

        for i in 0..SIDES {
            let next = (i + 1) % SIDES;
            self.push_tri(top_center, top_ring[i], top_ring[next]);
            self.push_tri(top_ring[next], top_ring[i], bot_ring[i]);
            self.push_tri(top_ring[next], bot_ring[i], bot_ring[next]);
        }
    }

    fn build_relief_details(&mut self) {
        let front_count = TORSO_ROWS * TORSO_COLS;
        let back_count = TORSO_ROWS * TORSO_COLS;
        let center_col = TORSO_COLS / 2;

        // 1. Two Symmetrical 5x5 Curved Chest Cargo Pockets + 5x3 Overlapping Buttonhole Flaps
        for &ix_c in &[8.0_f32, 16.0_f32] {
            self.add_curved_grid_patch(
                ix_c,
                18.2,
                2.20,
                2.80,
                0.0055,
                0.24,
                [0.77, 0.85],
                [0.87, 0.97],
                5,
                5,
            );
            self.add_curved_grid_patch(
                ix_c,
                21.65,
                2.28,
                0.95,
                0.0082,
                0.22,
                [0.77, 0.72],
                [0.87, 0.83],
                5,
                3,
            );
        }

        // 2. Two 5x3 Curved Shoulder Epaulets hugging shoulder contour
        for &(ix_ep, ix_btn) in &[(4.2_f32, 6.2_f32), (19.8_f32, 17.8_f32)] {
            self.add_curved_grid_patch(
                ix_ep,
                28.3,
                2.10,
                0.62,
                0.0045,
                0.0,
                [0.64, 0.86],
                [0.74, 0.96],
                5,
                3,
            );
            let (btn_pos, btn_norm) = self.sample_front_surface(ix_btn, 28.3);
            self.add_attached_button(
                self.front_start,
                front_count,
                TORSO_COLS,
                btn_pos.add(btn_norm.scale(0.0045)),
                btn_norm,
                0.0072,
                0.0032,
            );
        }

        // 3. Six Center-Front Placket Orange 4-Hole Buttons
        for &iy in &[25_usize, 20, 15, 11, 6, 1] {
            let (p, n) = self.sample_front_surface(center_col as f32, iy as f32);
            self.add_attached_button(
                self.front_start,
                front_count,
                TORSO_COLS,
                p.add(n.scale(0.0005)),
                n,
                0.0078,
                0.0034,
            );
        }

        // 4. Four Back-Side Waistband Adjuster Tab Buttons
        for &ix_b in &[3_usize, 4, 20, 21] {
            let back_v = self.back_idx(ix_b, 1) as usize;
            let p = self.skin[back_v].rest;
            let n = Vec3::new(
                self.normals[back_v * 3],
                self.normals[back_v * 3 + 1],
                self.normals[back_v * 3 + 2],
            )
            .normalized_or(Vec3::new(0.0, 0.0, -1.0));
            self.add_attached_button(
                self.back_start,
                back_count,
                TORSO_COLS,
                p.add(n.scale(0.0005)),
                n,
                0.0072,
                0.0032,
            );
        }
    }

    pub fn set_pose(
        &mut self,
        lsx: f32, lsy: f32, lsz: f32,
        rsx: f32, rsy: f32, rsz: f32,
        lex: f32, ley: f32, lez: f32,
        rex: f32, rey: f32, rez: f32,
        lhx: f32, lhy: f32, lhz: f32,
        rhx: f32, rhy: f32, rhz: f32,
        smoothing: f32,
    ) {
        let a = clamp(smoothing, 0.05, 1.0);
        let lerp3 = |cur: [f32; 3], nxt: [f32; 3]| -> [f32; 3] {
            [
                cur[0] + (nxt[0] - cur[0]) * a,
                cur[1] + (nxt[1] - cur[1]) * a,
                cur[2] + (nxt[2] - cur[2]) * a,
            ]
        };

        self.smoothed_pose.ls = lerp3(self.smoothed_pose.ls, [lsx, lsy, lsz]);
        self.smoothed_pose.rs = lerp3(self.smoothed_pose.rs, [rsx, rsy, rsz]);
        self.smoothed_pose.le = lerp3(self.smoothed_pose.le, [lex, ley, lez]);
        self.smoothed_pose.re = lerp3(self.smoothed_pose.re, [rex, rey, rez]);
        self.smoothed_pose.lh = lerp3(self.smoothed_pose.lh, [lhx, lhy, lhz]);
        self.smoothed_pose.rh = lerp3(self.smoothed_pose.rh, [rhx, rhy, rhz]);
    }

    pub fn step(&mut self, dt_raw: f32, wind_strength: f32, cloth_stiffness: f32) {
        let dt = clamp(dt_raw, 0.004, 0.033);
        self.sim_time += dt;

        let ls = Vec3::new(self.smoothed_pose.ls[0], self.smoothed_pose.ls[1], self.smoothed_pose.ls[2]);
        let rs = Vec3::new(self.smoothed_pose.rs[0], self.smoothed_pose.rs[1], self.smoothed_pose.rs[2]);
        let le = Vec3::new(self.smoothed_pose.le[0], self.smoothed_pose.le[1], self.smoothed_pose.le[2]);
        let re = Vec3::new(self.smoothed_pose.re[0], self.smoothed_pose.re[1], self.smoothed_pose.re[2]);
        let lh = Vec3::new(self.smoothed_pose.lh[0], self.smoothed_pose.lh[1], self.smoothed_pose.lh[2]);
        let rh = Vec3::new(self.smoothed_pose.rh[0], self.smoothed_pose.rh[1], self.smoothed_pose.rh[2]);

        let shoulder_mid = ls.add(rs).scale(0.5);
        let hip_mid = lh.add(rh).scale(0.5);
        let spine_vec = shoulder_mid.sub(hip_mid);
        let torso_len = spine_vec.len().max(0.20);
        let shoulder_span = ls.sub(rs).len().max(0.18);

        self.scale_x = clamp(shoulder_span / CANONICAL_SHOULDER_SPAN, 0.60, 1.75);
        self.scale_y = clamp(torso_len / CANONICAL_TORSO_LEN, 0.60, 1.75);
        self.scale_z = 0.55 * self.scale_x + 0.45 * self.scale_y;

        let upper_frame = Mat3::orthonormal_from_xy(ls.sub(rs), spine_vec);
        let lower_frame = Mat3::orthonormal_from_xy(lh.sub(rh), spine_vec);

        let canon_l_dir = Vec3::new(0.62, -0.78, 0.06).normalized_or(Vec3::new(1.0, -0.5, 0.0));
        let canon_r_dir = Vec3::new(-0.62, -0.78, 0.06).normalized_or(Vec3::new(-1.0, -0.5, 0.0));

        let live_l_dir = le.sub(ls).normalized_or(upper_frame.mul_vec(canon_l_dir));
        let live_r_dir = re.sub(rs).normalized_or(upper_frame.mul_vec(canon_r_dir));

        let arm_l_frame = Self::build_arm_frame(live_l_dir, upper_frame.c2);
        let arm_r_frame = Self::build_arm_frame(live_r_dir, upper_frame.c2);

        let canon_l_frame = Self::build_arm_frame(canon_l_dir, Vec3::new(0.0, 0.0, 1.0));
        let canon_r_frame = Self::build_arm_frame(canon_r_dir, Vec3::new(0.0, 0.0, 1.0));

        let body_vel = shoulder_mid.sub(self.prev_shoulder_mid).scale(1.0 / dt);
        self.prev_shoulder_mid = shoulder_mid;

        // Seat collar base naturally at clavicle level (26.5 cm above torso origin)
        let torso_origin = shoulder_mid.sub(upper_frame.c1.scale(0.265 * self.scale_y));
        let stiffness_mult = clamp(cloth_stiffness, 0.30, 1.5);
        let breath = (self.sim_time * 2.1).sin() * 0.0030;

        for i in 0..self.vertex_count {
            let sk = self.skin[i];
            if !sk.is_cloth_sim {
                continue;
            }

            let scaled_rest = Vec3::new(
                sk.rest.x * self.scale_x,
                sk.rest.y * self.scale_y,
                sk.rest.z * self.scale_z,
            );
            let frame_t = Mat3::blend_orthonormal(lower_frame, upper_frame, sk.torso_t);
            let mut skinned = torso_origin.add(frame_t.mul_vec(scaled_rest));

            if sk.arm_l_w > 1e-4 {
                let local_in_canon = Vec3::new(
                    sk.arm_local.dot(canon_l_frame.c0) * self.scale_x,
                    sk.arm_local.dot(canon_l_frame.c1) * self.scale_z,
                    sk.arm_local.dot(canon_l_frame.c2) * self.scale_z,
                );
                let arm_pos = ls.add(arm_l_frame.mul_vec(local_in_canon));
                skinned = skinned.lerp(arm_pos, sk.arm_l_w);
            }
            if sk.arm_r_w > 1e-4 {
                let local_in_canon = Vec3::new(
                    sk.arm_local.dot(canon_r_frame.c0) * self.scale_x,
                    sk.arm_local.dot(canon_r_frame.c1) * self.scale_z,
                    sk.arm_local.dot(canon_r_frame.c2) * self.scale_z,
                );
                let arm_pos = rs.add(arm_r_frame.mul_vec(local_in_canon));
                skinned = skinned.lerp(arm_pos, sk.arm_r_w);
            }

            if sk.rest.z > 0.04 && sk.rest.y > -0.05 && sk.rest.y < 0.22 {
                skinned = skinned.add(upper_frame.c2.scale(breath));
            }

            self.target_pos[i] = skinned;

            let idx3 = i * 3;
            let curr = Vec3::new(
                self.positions[idx3],
                self.positions[idx3 + 1],
                self.positions[idx3 + 2],
            );
            let prev = self.prev_pos[i];
            let vel = curr.sub(prev).scale(0.86);

            let wave = (self.sim_time * 4.2 + sk.rest.y * 9.0 + sk.rest.x * 7.0).sin()
                * wind_strength
                * 0.012
                * (1.0 - sk.pin_stiffness);
            let flutter = upper_frame
                .c2
                .scale(wave)
                .sub(body_vel.scale(0.0010 * (1.0 - sk.pin_stiffness)));
            let gravity = Vec3::new(0.0, -1.2 * dt * dt * (1.0 - sk.pin_stiffness), 0.0);

            let mut next = curr.add(vel).add(gravity).add(flutter);
            let pull = clamp(sk.pin_stiffness * stiffness_mult, 0.14, 0.96);
            next = next.lerp(skinned, pull);

            self.prev_pos[i] = curr;
            self.positions[idx3] = next.x;
            self.positions[idx3 + 1] = next.y;
            self.positions[idx3 + 2] = next.z;
        }

        // 2 fast XPBD spring passes keep fabric crisp while cutting mobile CPU cost
        let avg_scale = 0.5 * (self.scale_x + self.scale_y);
        for _iter in 0..2 {
            for s_idx in 0..self.springs.len() {
                let sp = self.springs[s_idx];
                let ia = sp.a as usize * 3;
                let ib = sp.b as usize * 3;
                let pa = Vec3::new(self.positions[ia], self.positions[ia + 1], self.positions[ia + 2]);
                let pb = Vec3::new(self.positions[ib], self.positions[ib + 1], self.positions[ib + 2]);
                let delta = pb.sub(pa);
                let dist = delta.len();
                if dist > 1e-6 {
                    let target_len = sp.rest_len * avg_scale;
                    let diff = (dist - target_len) / dist;
                    let wa = 1.0 - self.skin[sp.a as usize].pin_stiffness * 0.72;
                    let wb = 1.0 - self.skin[sp.b as usize].pin_stiffness * 0.72;
                    let w_sum = (wa + wb).max(1e-4);
                    let corr = delta.scale(diff * sp.compliance * 0.48);

                    let ca = corr.scale(wa / w_sum);
                    let cb = corr.scale(wb / w_sum);
                    self.positions[ia] += ca.x;
                    self.positions[ia + 1] += ca.y;
                    self.positions[ia + 2] += ca.z;
                    self.positions[ib] -= cb.x;
                    self.positions[ib + 1] -= cb.y;
                    self.positions[ib + 2] -= cb.z;
                }
            }
        }

        let min_rx = 0.146 * self.scale_x;
        let min_rz = 0.070 * self.scale_z;
        for i in 0..self.vertex_count {
            let sk = self.skin[i];
            if !sk.is_cloth_sim || !sk.collidable || sk.arm_l_w > 0.3 || sk.arm_r_w > 0.3 {
                continue;
            }
            if sk.rest.y < -0.32 || sk.rest.y > 0.29 {
                continue;
            }
            let idx3 = i * 3;
            let p = Vec3::new(self.positions[idx3], self.positions[idx3 + 1], self.positions[idx3 + 2]);
            let frame_t = Mat3::blend_orthonormal(lower_frame, upper_frame, sk.torso_t);
            let rel = p.sub(torso_origin);
            let lx = rel.dot(frame_t.c0);
            let ly = rel.dot(frame_t.c1);
            let lz = rel.dot(frame_t.c2);

            let ell = (lx / min_rx).powi(2) + (lz / min_rz).powi(2);
            if ell < 1.0 && ell > 1e-4 {
                let push = 1.0 / ell.sqrt();
                let pushed_rel = frame_t
                    .c0
                    .scale(lx * push)
                    .add(frame_t.c1.scale(ly))
                    .add(frame_t.c2.scale(lz * push));
                let corrected = torso_origin.add(pushed_rel);
                self.positions[idx3] = corrected.x;
                self.positions[idx3 + 1] = corrected.y;
                self.positions[idx3 + 2] = corrected.z;
            }
        }

        for att in &self.attachments {
            let ic = att.anchor_center as usize * 3;
            let iu0 = att.anchor_u0 as usize * 3;
            let iu1 = att.anchor_u1 as usize * 3;
            let iv0 = att.anchor_v0 as usize * 3;
            let iv1 = att.anchor_v1 as usize * 3;

            let pc = Vec3::new(self.positions[ic], self.positions[ic + 1], self.positions[ic + 2]);
            let pu0 = Vec3::new(self.positions[iu0], self.positions[iu0 + 1], self.positions[iu0 + 2]);
            let pu1 = Vec3::new(self.positions[iu1], self.positions[iu1 + 1], self.positions[iu1 + 2]);
            let pv0 = Vec3::new(self.positions[iv0], self.positions[iv0 + 1], self.positions[iv0 + 2]);
            let pv1 = Vec3::new(self.positions[iv1], self.positions[iv1 + 1], self.positions[iv1 + 2]);

            let pu = pu1.sub(pu0).normalized_or(upper_frame.c0);
            let pv = pv1.sub(pv0).normalized_or(upper_frame.c1);
            let pn = pu.cross(pv).normalized_or(upper_frame.c2);

            let world = pc
                .add(pu.scale(att.local_offset.x * self.scale_x))
                .add(pv.scale(att.local_offset.y * self.scale_y))
                .add(pn.scale(att.local_offset.z * self.scale_z));

            let dst = att.vert_idx as usize * 3;
            self.positions[dst] = world.x;
            self.positions[dst + 1] = world.y;
            self.positions[dst + 2] = world.z;
        }

        self.compute_normals();
    }

    #[inline]
    fn build_arm_frame(arm_dir: Vec3, torso_fwd: Vec3) -> Mat3 {
        let x = arm_dir.normalized_or(Vec3::new(1.0, 0.0, 0.0));
        let y = torso_fwd.cross(x).normalized_or(Vec3::new(0.0, 1.0, 0.0));
        let z = x.cross(y).normalized_or(Vec3::new(0.0, 0.0, 1.0));
        Mat3 { c0: x, c1: y, c2: z }
    }

    fn compute_normals(&mut self) {
        self.normals.fill(0.0);

        for tri in self.indices.chunks_exact(3) {
            let i0 = tri[0] as usize * 3;
            let i1 = tri[1] as usize * 3;
            let i2 = tri[2] as usize * 3;

            let p0 = Vec3::new(self.positions[i0], self.positions[i0 + 1], self.positions[i0 + 2]);
            let p1 = Vec3::new(self.positions[i1], self.positions[i1 + 1], self.positions[i1 + 2]);
            let p2 = Vec3::new(self.positions[i2], self.positions[i2 + 1], self.positions[i2 + 2]);

            let fnrm = p1.sub(p0).cross(p2.sub(p0));

            for &idx in &[i0, i1, i2] {
                self.normals[idx] += fnrm.x;
                self.normals[idx + 1] += fnrm.y;
                self.normals[idx + 2] += fnrm.z;
            }
        }

        for n in self.normals.chunks_exact_mut(3) {
            let l2 = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
            if l2 > 1e-12 {
                let inv = 1.0 / l2.sqrt();
                n[0] *= inv;
                n[1] *= inv;
                n[2] *= inv;
            } else {
                n[2] = 1.0;
            }
        }
    }
}

// ============================================================================
// Single-Threaded WASM Global Instance + Zero-Copy C-ABI Exports
// ============================================================================

struct GlobalEngine(UnsafeCell<Option<WearpackEngine>>);
unsafe impl Sync for GlobalEngine {}

static ENGINE: GlobalEngine = GlobalEngine(UnsafeCell::new(None));

#[inline]
fn with_engine<R>(f: impl FnOnce(&mut WearpackEngine) -> R) -> R {
    unsafe {
        let slot = &mut *ENGINE.0.get();
        if slot.is_none() {
            *slot = Some(WearpackEngine::new());
        }
        f(slot.as_mut().unwrap())
    }
}

#[no_mangle]
pub extern "C" fn wearpack_init() -> u32 {
    unsafe {
        *ENGINE.0.get() = Some(WearpackEngine::new());
    }
    with_engine(|e| e.vertex_count as u32)
}

#[no_mangle]
pub extern "C" fn wearpack_vertex_count() -> u32 {
    with_engine(|e| e.vertex_count as u32)
}

#[no_mangle]
pub extern "C" fn wearpack_index_count() -> u32 {
    with_engine(|e| e.indices.len() as u32)
}

#[no_mangle]
pub extern "C" fn wearpack_positions_ptr() -> *const f32 {
    with_engine(|e| e.positions.as_ptr())
}

#[no_mangle]
pub extern "C" fn wearpack_normals_ptr() -> *const f32 {
    with_engine(|e| e.normals.as_ptr())
}

#[no_mangle]
pub extern "C" fn wearpack_uvs_ptr() -> *const f32 {
    with_engine(|e| e.uvs.as_ptr())
}

#[no_mangle]
pub extern "C" fn wearpack_indices_ptr() -> *const u32 {
    with_engine(|e| e.indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn wearpack_set_pose(
    lsx: f32, lsy: f32, lsz: f32,
    rsx: f32, rsy: f32, rsz: f32,
    lex: f32, ley: f32, lez: f32,
    rex: f32, rey: f32, rez: f32,
    lhx: f32, lhy: f32, lhz: f32,
    rhx: f32, rhy: f32, rhz: f32,
    smoothing: f32,
) {
    with_engine(|e| {
        e.set_pose(
            lsx, lsy, lsz, rsx, rsy, rsz,
            lex, ley, lez, rex, rey, rez,
            lhx, lhy, lhz, rhx, rhy, rhz,
            smoothing,
        );
    });
}

#[no_mangle]
pub extern "C" fn wearpack_step(dt: f32, wind_strength: f32, cloth_stiffness: f32) {
    with_engine(|e| e.step(dt, wind_strength, cloth_stiffness));
}

#[no_mangle]
pub extern "C" fn wearpack_reset_pose() {
    with_engine(|e| {
        e.smoothed_pose = PoseInput::default();
        e.step(0.016, 0.25, 0.72);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mesh_topology_and_winding() {
        let mut eng = WearpackEngine::new();
        assert!(eng.vertex_count > 2000);
        assert!(eng.indices.len() % 3 == 0);
        assert_eq!(eng.positions.len(), eng.vertex_count * 3);
        assert_eq!(eng.normals.len(), eng.vertex_count * 3);
        assert_eq!(eng.uvs.len(), eng.vertex_count * 2);

        for &idx in &eng.indices {
            assert!((idx as usize) < eng.vertex_count);
        }
        for &v in eng.positions.iter().chain(eng.normals.iter()).chain(eng.uvs.iter()) {
            assert!(v.is_finite());
        }

        let front_chest_idx = eng.front_idx(TORSO_COLS / 2, TORSO_ROWS / 2) as usize * 3;
        assert!(eng.normals[front_chest_idx + 2] > 0.7);

        let back_chest_idx = eng.back_idx(TORSO_COLS / 2, TORSO_ROWS / 2) as usize * 3;
        assert!(eng.normals[back_chest_idx + 2] < -0.7);

        eng.set_pose(
            0.22, 0.27, 0.05,
            -0.22, 0.23, -0.05,
            0.40, 0.34, 0.12,
            -0.38, 0.02, 0.05,
            0.14, -0.30, -0.04,
            -0.14, -0.32, 0.04,
            0.5,
        );
        for _ in 0..120 {
            eng.step(1.0 / 60.0, 0.6, 0.72);
        }
        for &p in &eng.positions {
            assert!(p.is_finite() && p.abs() < 3.0);
        }
    }
}
