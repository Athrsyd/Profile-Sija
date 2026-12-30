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
    maskAge: { value: 1000 },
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
      uniform float stage, span, maskAge;
      uniform vec2 cover;
      uniform vec4 shoulders, nearArm;
      uniform float facing, nearWeight;
      uniform vec3 arms[6];

      // The third component is visibility weighted by depth in front of the shirt.
      float capsule(vec2 p, vec3 a, vec3 b, float ra, float rb, float pad) {
        vec2 d = b.xy - a.xy;
        float t = clamp(dot(p-a.xy, d) / max(dot(d,d), 0.00001), 0., 1.);
        float r = mix(ra, rb, t) + pad;
        float dist = length(p - a.xy - d*t) / span;
        return (1. - smoothstep(r-0.015, r+0.015, dist)) * mix(a.z,b.z,t);
      }
      float armsAt(vec2 p, float pad) {
        float a = max(capsule(p, arms[0], arms[1], 0.098, 0.073, pad),
                      capsule(p, arms[1], arms[2], 0.090, 0.115, pad));
        float b = max(capsule(p, arms[3], arms[4], 0.098, 0.073, pad),
                      capsule(p, arms[4], arms[5], 0.090, 0.115, pad));
        return max(a,b);
      }
      void main() {
        vec2 p = screen * vec2(stage,1.);
        vec2 uv = vec2(0.5) + p * vec2(1.,-1.) / cover;
        vec2 classes = texture2D(mask, uv).rg;
        float fresh = 1. - smoothstep(155., 330., maskAge);
        vec2 up = vec2(-shoulders.w, shoulders.z);
        vec2 local = (p - shoulders.xy) / span;
        float x = abs(dot(local, shoulders.zw));
        float y = dot(local, up);
        // Expose the real neck through the V even if no segmentation is available.
        float neck = smoothstep(0.08, 0.62, facing) * (1. - smoothstep(0.135, 0.166, x)) *
          smoothstep(-0.045, -0.020, y - x*0.83);
        float head = max(classes.r, classes.g * neck);
        float armsMask = armsAt(p, 0.075);
        // In profile the exposed upper arm can cross the side seam before
        // the forearm does. Keep the sleeve itself intact above the cuff.
        vec2 axis = nearArm.zw - nearArm.xy;
        float along = clamp(dot(p - nearArm.xy, axis) / max(dot(axis,axis), 0.00001), 0., 1.);
        float dist = length(p - nearArm.xy - along*axis) / span;
        float exposed = nearWeight * smoothstep(0.70, 0.85, along);
        armsMask = max(armsMask, exposed * (1. - smoothstep(0.11, 0.16, dist)));
        float real = max(head, classes.g * armsMask);
        float approx = max(neck, armsAt(p, 0.0));
        float cut = mix(approx, real, fresh);
        float contact = armsAt(p + vec2(-0.008,0.020)*span, 0.012);
        float edge = fresh * exposed * (1. - smoothstep(0.08, 0.15, dist));
        float shade = 0.14 * max(contact, edge) * (1.-cut);
        gl_FragColor = vec4(vec3(cut+shade), cut);
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.renderOrder = 100;
  quad.frustumCulled = false;
  let maskTime = -Infinity;

  function updateMask(data: BodyMask, time: number) {
    if (mask.image.width !== data.width || mask.image.height !== data.height) mask.dispose();
    mask.image = { data: data.pixels, width: data.width, height: data.height };
    mask.needsUpdate = true;
    maskTime = time;
  }

  return {
    quad,
    updateMask,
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
      for (let side = 0; side < 2; side++) {
        const elbow = points[13 + side], wrist = points[15 + side];
        const index = points[19 + side], pinky = points[17 + side];
        const front = ((a.z + b.z) * 0.5 - wrist.z) * width / span;
        const present = THREE.MathUtils.smoothstep(wrist.visibility, 0.35, 0.75);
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
          depth * Math.max(index.visibility, pinky.visibility),
        );
      }
    },
    tick(time: number) {
      uniforms.maskAge.value = Math.min(1000, time - maskTime);
    },
    dispose() {
      mask.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
