//! Pose-driven deformation of the Blender SMKN26 V4 mesh. Stage height = 1.
//! The caller fills REST once, writes six landmarks per observation, and uploads
//! interleaved positions/normals from OUTPUT directly to WebGL.
use std::cell::RefCell;

const SHOULDERS: f32 = 0.38;
const SPINE: f32 = 0.52;
const PIVOT: f32 = 0.60;
const UP: Vec3 = Vec3::new(0., 1., 0.);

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
        Self {
            c0: x,
            c1: y,
            c2: z,
        }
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

// Keep gravity upright when left/right reverse on screen. Near profile the
// shoulder line can be a single pixel, so use the torso for roll instead.
fn body_up(across: Vec3, spine: Vec3) -> Vec3 {
    let roll = Vec3::new(-across.y * across.x.signum(), across.x.abs(), 0.);
    let torso = Vec3::new(spine.x, spine.y, 0.).normalized_or(UP);
    let trust_roll = smoothstep(0.16, 0.60, across.x.abs() / across.len().max(0.01));
    torso
        .lerp(roll.normalized_or(UP), trust_roll)
        .normalized_or(UP)
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
pub struct Vertex {
    p: Vec3,
    n: Vec3,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
pub struct Point {
    p: Vec3,
    visibility: f32,
}

// Calculated once in rest space. Stitching, pocket flaps and duplicate seam
// vertices share the fabric's motion without any per-frame trigonometry.
#[derive(Clone, Copy, Default)]
struct Cloth {
    sleeve: f32,
    lift: f32,
    wrinkle: f32,
    slope: f32,
}

impl Cloth {
    fn at(p: Vec3) -> Self {
        let x = p.x.abs();
        let inner = smoothstep(0.249, 0.275, x + (p.z * p.z * 2.65).min(0.027));
        let cap = smoothstep(0.177, 0.288, x);
        let blend = smoothstep(0.418, 0.557, p.y);
        let envelope = smoothstep(0.07, 0.16, p.y) * (1. - smoothstep(0.285, 0.405, p.y));
        let (wave, slope) = (p.y * 73. + x * 19. + 1.6 * (p.x * 15.).sin()).sin_cos();
        Self {
            sleeve: (inner + blend * (cap - inner)) * smoothstep(0.335, 0.36, p.y),
            lift: smoothstep(0.105, 0.235, x) * smoothstep(0.31, 0.555, p.y),
            wrinkle: 0.008 * envelope * wave,
            slope: 0.008 * 73. * envelope * slope,
        }
    }
}

#[derive(Default)]
struct Rig {
    rest: Vec<Vertex>,
    output: Vec<Vertex>,
    cloth: Vec<Cloth>,
    input: [Point; 6],
    target: [Vec3; 6],
    joints: [Vec3; 6],
    previous: Vec3,
    sway: Vec3,
    velocity: Vec3,
    ready: bool,
}

// Shortest rotation between unit sleeve axes. Compute only twice per draw.
fn sleeve_rotation(frame: Mat3, side: f32, arm: Vec3) -> Mat3 {
    let outward = frame.c0.scale(side);
    let rest = outward
        .scale(0.165)
        .sub(frame.c1.scale(0.175))
        .normalized_or(outward);
    let dir = arm.normalized_or(rest);
    // Reserve room for the ribcage when arms are hanging at the sides.
    let reach = smoothstep(0.28, 0.86, dir.dot(frame.c2).abs());
    let clearance = 0.30 - reach * 0.42;
    let aim = dir
        .add(outward.scale((clearance - dir.dot(outward)).max(0.0)))
        .normalized_or(rest);
    let axis = rest.cross(aim);
    let k = 1.0 / (1.0 + rest.dot(aim)).max(0.08);
    let rotate = |u: Vec3| {
        let v = axis.cross(u);
        u.add(v).add(axis.cross(v).scale(k))
    };
    Mat3 {
        c0: rotate(frame.c0),
        c1: rotate(frame.c1),
        c2: rotate(frame.c2),
    }
}

impl Rig {
    // Landmarks are supplied in MediaPipe order 11, 12, 13, 14, 23, 24.
    fn observe(&mut self, dt: f32) {
        if !self.ready {
            for (weight, v) in self.cloth.iter_mut().zip(&self.rest) {
                *weight = Cloth::at(v.p);
            }
        }
        let mut points = self.input.map(|v| v.p);
        let dx = points[0].sub(points[1]);
        let span = dx.len().max(0.01);
        let across = dx.scale(1.0 / span);
        let origin = points[0].lerp(points[1], 0.5);
        let left = self.input[4].visibility;
        let right = self.input[5].visibility;
        let hip_trust = smoothstep(0.2, 0.74, 0.65 * left.min(right) + 0.35 * left.max(right));
        let spine = origin.sub(points[4].lerp(points[5], 0.5));
        let up = body_up(dx, UP.scale(span).lerp(spine, hip_trust));
        // A cropped hip may still give a usable direction. Retain only a
        // bounded fraction of its inclination, never the extrapolated length.
        let lean = up.lerp(
            spine.normalized_or(up),
            0.42 * smoothstep(0.04, 0.38, left.max(right)),
        );
        let inferred = origin.sub(lean.normalized_or(up).scale(span * SPINE / SHOULDERS));
        for i in 0..2 {
            let side = if i == 0 { 1.0 } else { -1.0 };
            let elbow = points[i]
                .add(across.scale(side * span * 0.20))
                .sub(up.scale(span * 0.70));
            points[i + 2] = elbow.lerp(
                points[i + 2],
                smoothstep(0.32, 0.75, self.input[i + 2].visibility),
            );
            let hip = inferred.add(dx.scale(side * 0.38));
            points[i + 4] = hip.lerp(points[i + 4], hip_trust);
        }
        if !self.ready || dt > 0.35 {
            self.target = points;
            self.joints = points;
            self.previous = origin;
            self.sway = Vec3::default();
            self.velocity = Vec3::default();
            self.ready = true;
            return;
        }
        // Increase cutoff with movement measured in shoulder spans per second.
        // Both shoulders share a cutoff so small errors don't change shirt width.
        let dt = dt.clamp(0.01, 0.20);
        for i in [0, 2, 4] {
            let movement = points[i]
                .sub(self.target[i])
                .len()
                .max(points[i + 1].sub(self.target[i + 1]).len())
                / (span * dt);
            let alpha = 1.0 - (-dt * (9.0 + movement.min(4.) * 29.0)).exp();
            for j in i..=i + 1 {
                self.target[j] = self.target[j].lerp(points[j], alpha);
            }
        }
    }

    fn step(&mut self, dt: f32, size: f32, offset: f32) {
        if !self.ready {
            return;
        }
        let dt = dt.clamp(0.001, 0.05);
        let follow = 1.0 - (-dt * 52.).exp();
        for (point, target) in self.joints.iter_mut().zip(self.target) {
            *point = point.lerp(target, follow);
        }
        let [ls, rs, le, re, lh, rh] = self.joints;
        let shoulders = ls.sub(rs);
        let span = shoulders.len().max(0.01);
        let center = ls.lerp(rs, 0.5);
        let hips = lh.lerp(rh, 0.5);
        let spine = center.sub(hips);
        let up = body_up(shoulders, spine);
        let direction = spine.normalized_or(up);
        // Pitch the chest in depth, keeping both ends of the shoulder axis
        // pinned. The belt follows less so the waist can bend independently.
        let flat = Mat3::orthonormal_from_xy(shoulders, up);
        let pitch = direction.dot(flat.c2).clamp(-0.82, 0.82);
        let chest = up
            .scale((1. - pitch * pitch).sqrt())
            .add(flat.c2.scale(pitch * 1.28));
        let upper = Mat3::orthonormal_from_xy(shoulders, chest);
        let belt = lh.sub(rh);
        let pelvis = body_up(belt, UP);
        let lower =
            Mat3::orthonormal_from_xy(shoulders.lerp(belt, 0.69), pelvis.lerp(direction, 0.44));
        let width = span / SHOULDERS;
        let sx = width * size;
        let sy = (spine.len() / SPINE).clamp(width * 0.74, width * 1.22) * (0.65 + 0.35 * size);
        let waist = (belt.len() / (span * 0.76)).clamp(0.92, 1.12);
        let start = center.add(up.scale(span * offset));
        let top = upper.c1.sub(direction);
        let bottom = lower.c1.sub(direction);
        let compression = upper.c1.sub(lower.c1);
        let squeeze_x = compression.dot(upper.c0);
        let squeeze_z = compression.dot(upper.c2);
        // Damped hem lag in stage space. Bound both tracking errors and time steps.
        let delta = center.sub(self.previous);
        self.previous = center;
        let lag = self.sway.sub(delta);
        self.sway = lag.scale((0.055 * span / lag.len().max(1e-6)).min(1.));
        self.velocity = self
            .velocity
            .sub(self.sway.scale(dt * 260.))
            .scale((-dt * 19.).exp());
        self.sway = self.sway.add(self.velocity.scale(dt));

        let sleeves = [
            sleeve_rotation(upper, 1., le.sub(ls)),
            sleeve_rotation(upper, -1., re.sub(rs)),
        ];
        let raised = [le.sub(ls), re.sub(rs)]
            .map(|d| smoothstep(-0.72, 0.08, d.normalized_or(up.scale(-1.)).dot(up)));

        for ((v, out), cloth) in self.rest.iter().zip(&mut self.output).zip(&self.cloth) {
            let p = v.p;
            // Cubic Hermite centerline. Rotate each cross-section with its
            // tangent to keep the chest round when the wearer bends or twists.
            let h = (PIVOT - p.y) / SPINE;
            let t = h.clamp(0., 1.);
            let u = 1. - t;
            let twist = t * t * (3. - 2. * t);
            let tangent = direction
                .add(top.scale(u * (1. - 3. * t)))
                .add(bottom.scale(t * (3. * t - 2.)));
            let axis = Mat3::orthonormal_from_xy(upper.c0.lerp(lower.c0, twist), tangent);
            let curve = direction
                .scale(t)
                .add(top.scale(t * u * u))
                .sub(bottom.scale(t * t * u))
                .add(axis.c1.scale(h - t));
            let base = start
                .sub(curve.scale(SPINE * sy))
                .add(self.sway.scale(t * t));
            let squeeze = (p.x * 4. * squeeze_x + p.z * 8. * squeeze_z).clamp(0., 0.8);
            let fold = cloth.wrinkle * squeeze;
            let radial = Vec3::new(
                p.x * (1. + (waist - 1.) * t + 4. * fold),
                0.,
                p.z * (1. + 8. * fold),
            );
            let mut pos = base.add(axis.mul_vec(radial).scale(sx));
            let mut normal = axis.mul_vec(v.n).sub(axis.c1.scale(cloth.slope * squeeze));
            let side_idx = (p.x < 0.) as usize;
            let w = cloth.sleeve;
            pos = pos.add(upper.c1.scale(0.035 * sx * cloth.lift * raised[side_idx]));
            if w > 0. {
                let side = p.x.signum();
                let pivot = side * SHOULDERS * 0.5;
                let sleeve = sleeves[side_idx];
                let local = Vec3::new(p.x - pivot, p.y - PIVOT, p.z).scale(sx);
                let origin = start.add(upper.c0.scale(pivot * sx));
                let arm = origin.add(sleeve.mul_vec(local));
                pos = pos.lerp(arm, w);
                normal = normal.lerp(sleeve.mul_vec(v.n), w);
            }
            *out = Vertex {
                p: pos,
                n: normal.normalized_or(upper.c2),
            };
        }
    }
}

// One instance per try-on session. No capacity changes after init.
thread_local! { static RIG: RefCell<Rig> = RefCell::new(Rig::default()); }

#[no_mangle]
pub extern "C" fn wearpack_init(count: usize) -> *mut Vertex {
    RIG.with_borrow_mut(|r| {
        *r = Rig {
            rest: vec![Vertex::default(); count],
            output: vec![Vertex::default(); count],
            cloth: vec![Cloth::default(); count],
            ..Rig::default()
        };
        r.rest.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn wearpack_output_ptr() -> *const Vertex {
    RIG.with_borrow(|r| r.output.as_ptr())
}
#[no_mangle]
pub extern "C" fn wearpack_pose_ptr() -> *mut Point {
    RIG.with_borrow_mut(|r| r.input.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn wearpack_observe(dt: f32) {
    RIG.with_borrow_mut(|r| r.observe(dt));
}
#[no_mangle]
pub extern "C" fn wearpack_step(dt: f32, size: f32, offset: f32) {
    RIG.with_borrow_mut(|r| r.step(dt, size, offset));
}
