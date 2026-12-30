import * as THREE from "three";
import type { BodyMask, Landmark } from "./vision";

// The video is the DOM layer under a premultiplied WebGL canvas. Attenuating
// destination alpha reveals real camera pixels without a second video upload.
export function createOcclusion() {
  const mask = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  const uniforms = {
    mask: { value: mask },
    fresh: { value: 0 },
    aligned: { value: new THREE.Vector3() },
    presence: { value: 0 },
    radii: { value: new THREE.Vector2(0.115, 0.115) },
    shift: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    stage: { value: 1 },
    cover: { value: new THREE.Vector2(1, 1) },
    shoulders: { value: new THREE.Vector4() },
    facing: { value: 1 },
    nearArm: { value: new THREE.Vector4() },
    nearWeight: { value: 0 },
    arms: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
    span: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms,
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy * 0.5;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 screen;
      uniform sampler2D mask;
      uniform float stage, span, fresh, presence;
      uniform vec3 aligned;
      uniform vec2 radii;
      uniform vec4 shift[2];
      uniform vec2 cover;
      uniform vec4 shoulders, nearArm;
      uniform float facing, nearWeight;
      uniform vec3 arms[6];

      // Signed distance to a tapered forearm/palm, depth confidence and
      // position along the arm. The same field drives fallback and contact.
      vec3 segment(vec2 p, vec3 a, vec3 b, float ra, float rb) {
        vec2 d = b.xy - a.xy;
        float t = clamp(dot(p-a.xy, d) / max(dot(d,d), 0.00001), 0., 1.);
        float dist = length(p - a.xy - d*t) / span - mix(ra, rb, t);
        return vec3(dist, mix(a.z,b.z,t), t);
      }
      vec3 armField(vec2 p, vec3 elbow, vec3 wrist, vec3 tip, float radius) {
        vec3 arm = segment(p, elbow, wrist, 0.095, radius * 0.65);
        vec3 palm = segment(p, wrist, tip, radius * 0.78, radius);
        return arm.x < palm.x ? arm : vec3(palm.xy, 1.);
      }
      void main() {
        vec2 p = screen * vec2(stage,1.);
        vec2 uvScale = vec2(1.,-1.) / cover;
        vec2 uv = vec2(0.5) + p * uvScale;
        vec2 classes = texture2D(mask, uv).rg;
        vec2 up = vec2(-shoulders.w, shoulders.z);
        vec2 local = (p - shoulders.xy) / span;
        float x = abs(dot(local, shoulders.zw));
        float y = dot(local, up);
        float neck = smoothstep(0.08, 0.62, facing) * (1. - smoothstep(0.135, 0.166, x)) *
          smoothstep(-0.045, -0.020, y - x*0.83);
        float head = max(classes.r, classes.g * neck);
        vec3 left = armField(p, arms[0], arms[1], arms[2], radii.x);
        vec3 right = armField(p, arms[3], arms[4], arms[5], radii.y);
        vec2 gate = vec2(left.y,right.y) * (1. - smoothstep(vec2(0.015), 0.11 + 0.48 * radii, vec2(left.x,right.x)));
        bool useLeft = gate.x > gate.y;
        vec3 arm = useLeft ? left : right;
        float reach = max(gate.x,gate.y);
        // Segmentation runs less often than pose. Move the last skin mask by
        // the observed elbow/wrist displacement before sampling its silhouette.
        vec4 movement = useLeft ? shift[0] : shift[1];
        vec2 handUV = uv - mix(movement.xy, movement.zw, arm.z) * uvScale;
        float skin = texture2D(mask, handUV).g;

        vec2 axis = nearArm.zw - nearArm.xy;
        float along = clamp(dot(p - nearArm.xy, axis) / max(dot(axis,axis), 0.00001), 0., 1.);
        float dist = length(p - nearArm.xy - along*axis) / span;
        float exposed = nearWeight * smoothstep(0.70, 0.85, along);
        float upper = exposed * (1. - smoothstep(0.11, 0.16, dist));
        float headMix = fresh * aligned.z;
        float handMix = fresh * (useLeft ? aligned.x : aligned.y);
        float approx = arm.y * (1. - smoothstep(-0.025, 0.012, arm.x));
        float hand = mix(approx, skin * reach, handMix);
        float visible = max(mix(neck, head, headMix), max(hand, classes.g * upper * headMix));
        float cut = 1. - presence * (1. - visible);
        float shadow = texture2D(mask, handUV + vec2(-0.009,0.018)*span*uvScale).g;
        float shade = 0.16 * handMix * reach * shadow * (1.-cut);
        gl_FragColor = vec4(vec3(cut+shade), cut);
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.renderOrder = 100;
  quad.frustumCulled = false;
  let maskTime = -Infinity;
  let maskInterval = 120;
  let source: Landmark[] | undefined;

  function updateMask(data: BodyMask, time: number) {
    if (mask.image.width !== data.width || mask.image.height !== data.height) mask.dispose();
    mask.image = { data: data.pixels, width: data.width, height: data.height };
    mask.needsUpdate = true;
    const elapsed = time - maskTime;
    if (elapsed < 4000) maskInterval += (elapsed - maskInterval) * 0.35;
    maskInterval = Math.max(maskInterval, (time - data.captured) * 1.25);
    maskTime = time;
    source = data.landmarks;
  }

  return {
    quad,
    updateMask,
    reset() {
      maskTime = -Infinity;
      maskInterval = 120;
      source = undefined;
      uniforms.aligned.value.setScalar(0);
      uniforms.radii.value.set(0.115, 0.115);
    },
    updateJoints(points: Landmark[], aspect: number, width: number, height: number, span: number, depthDelta: number) {
      const a = points[11], b = points[12];
      const dx = (a.x - b.x) * width, dy = (b.y - a.y) * height;
      const facing = dx / span;
      const roll = Math.atan2(dy * Math.sign(dx), Math.abs(dx)) *
        THREE.MathUtils.smoothstep(Math.abs(facing), 0.16, 0.60);
      uniforms.facing.value = facing;
      uniforms.shoulders.value.set(
        (a.x + b.x - 1) * 0.5 * width, (1 - a.y - b.y) * 0.5 * height, Math.cos(roll), Math.sin(roll),
      );
      uniforms.stage.value = aspect;
      uniforms.cover.value.set(width, height);
      uniforms.span.value = span;
      const origin = source;
      if (origin) {
        // A mask may be several pose frames behind. Don't reveal background
        // from an old face or sleeve when the wearer has already moved.
        const motion = (id: number) => Math.hypot(
          (points[id].x - origin[id].x) * width, (points[id].y - origin[id].y) * height,
        ) / span;
        uniforms.aligned.value.z = 1 - THREE.MathUtils.smoothstep(
          Math.max(motion(0), motion(11), motion(12)), 0.04, 0.18,
        );
      }
      for (let side = 0; side < 2; side++) {
        const elbow = points[13 + side], wrist = points[15 + side];
        const index = points[19 + side], pinky = points[17 + side];
        const front = ((a.z + b.z) * 0.5 - wrist.z) * width / span;
        const close = THREE.MathUtils.smoothstep(front, 0.32, 1.35);
        const present = THREE.MathUtils.smoothstep(wrist.visibility, 0.22, 0.65);
        // Fingers spread and the palm grows in projection near the lens.
        const spread = Math.hypot((index.x - pinky.x) * width, (index.y - pinky.y) * height);
        const target = THREE.MathUtils.clamp(0.105 + close * 0.090 + spread / span * 0.26, 0.105, 0.29);
        const radii = uniforms.radii.value;
        radii.setComponent(side, THREE.MathUtils.lerp(radii.getComponent(side), target, 0.52));
        const near = (side === 0 ? depthDelta : -depthDelta) / span;
        const elbowFront = ((a.z + b.z) * 0.5 - elbow.z) * width / span;
        const elbowWeight = elbow.visibility * THREE.MathUtils.smoothstep(elbowFront, 0.02, 0.20);
        if (side === (depthDelta >= 0 ? 0 : 1)) {
          const shoulder = points[11 + side];
          uniforms.nearArm.value.set(
            (shoulder.x - 0.5) * width, (0.5 - shoulder.y) * height,
            (elbow.x - 0.5) * width, (0.5 - elbow.y) * height,
          );
          uniforms.nearWeight.value = elbowWeight * THREE.MathUtils.smoothstep(near, 0.45, 0.90);
        }
        const depth = present * THREE.MathUtils.smoothstep(front, -0.03, 0.14);
        const i = side * 3;
        uniforms.arms.value[i].set(
          (elbow.x - 0.5) * width, (0.5 - elbow.y) * height, Math.max(depth * elbow.visibility, elbowWeight),
        );
        uniforms.arms.value[i + 1].set((wrist.x - 0.5) * width, (0.5 - wrist.y) * height, depth);
        uniforms.arms.value[i + 2].set(
          (index.x + pinky.x - 1) * 0.5 * width, (1 - index.y - pinky.y) * 0.5 * height,
          depth * Math.max(close, index.visibility, pinky.visibility),
        );
        if (origin) {
          const e = origin[13 + side], w = origin[15 + side];
          const move = uniforms.shift.value[side].set(
            (elbow.x - e.x) * width, (e.y - elbow.y) * height,
            (wrist.x - w.x) * width, (w.y - wrist.y) * height,
          );
          // Translation is corrected in the shader, but a large change in
          // angle or depth means the old silhouette is no longer reliable.
          const delta = Math.hypot(move.x - move.z, move.y - move.w, (w.z - wrist.z) * width);
          const error = Math.max(delta, move.length() * 0.42) / span;
          uniforms.aligned.value.setComponent(side, 1 - THREE.MathUtils.smoothstep(error, 0.14, 0.44));
        }
      }
    },
    tick(time: number, presence: number) {
      uniforms.presence.value = presence;
      const hold = THREE.MathUtils.clamp(maskInterval * 1.65, 190, 3800);
      uniforms.fresh.value = 1 - THREE.MathUtils.smoothstep(time - maskTime, hold, hold + 180);
    },
    dispose() {
      mask.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
