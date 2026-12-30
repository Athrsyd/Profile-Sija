import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Observation } from "./vision";
import { createOcclusion } from "./occlusion";
import { assetBytes } from "./assetCache";
import hashes from "../../../wearpack-vto/assetHashes.json";

interface WearpackCore {
  memory: WebAssembly.Memory;
  wearpack_init(count: number): number;
  wearpack_output_ptr(): number;
  wearpack_pose_ptr(): number;
  wearpack_observe(dt: number): void;
  wearpack_step(dt: number, size: number, offset: number): void;
}

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// Rest-space UVs keep the twill attached to the cloth through deformation.
// A small mipmapped normal tile fades into a smooth weave at phone resolution.
function addCottonDetail({ geometry, material }: Part) {
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) + 0.46 * position.getZ(i)) / 0.085;
    uv[i * 2 + 1] = (position.getY(i) + 0.22 * position.getZ(i)) / 0.085;
  }
  geometry.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
  const size = 128;
  const texels = new Uint8Array(size * size * 4);
  const wave = Array.from({ length: size }, (_, i) => Math.sin(i * 2 * Math.PI / size));
  let seed = 26;
  for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) {
      const offset = 4 * (y * size + x);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const diagonal = wave[(24 * x + 32 * y) % size] * 17;
      texels[offset] = 128 + diagonal + wave[(x * 43) % size] * 9 + (seed & 31) - 16;
      texels[offset + 1] = 128 + diagonal + wave[(y * 47) % size] * 9 + (seed >>> 27) - 16;
      texels[offset + 2] = 252;
      texels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(texels, size, size);
  texture.channel = 1;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  material.normalMap = texture;
  material.normalScale.setScalar(0.56);
}

function fetchAsset(file: string, hash: string, signal: AbortSignal) {
  return assetBytes({ url: `/wp/${file}?v=${hash.slice(0, 12)}`, hash }, signal);
}

async function loadCore(signal: AbortSignal) {
  const bytes = await fetchAsset("wearpack_core.wasm", hashes.core, signal);
  const { instance } = await WebAssembly.instantiate(bytes);
  return instance.exports as unknown as WearpackCore;
}

// The original UV, index and colour buffers stay on the GPU. Only positions
// and normals change. Bind views after init, which may grow Wasm memory.
function bindCore(core: WearpackCore, parts: Part[]) {
  const count = parts.reduce((n, mesh) => n + mesh.geometry.attributes.position.count, 0);
  const restPtr = core.wearpack_init(count);
  const memory = core.memory.buffer;
  const rest = new Float32Array(memory, restPtr, count * 6);
  const pose = new Float32Array(memory, core.wearpack_pose_ptr(), 6 * 4);
  let offset = 0;
  const streams = parts.map(({ geometry }) => {
    const { position, normal } = geometry.attributes;
    const data = new Float32Array(memory, core.wearpack_output_ptr() + offset * 4, position.count * 6);
    for (let i = 0; i < position.count; ++i) {
      rest[offset++] = position.getX(i);
      rest[offset++] = position.getY(i);
      rest[offset++] = position.getZ(i);
      rest[offset++] = normal.getX(i);
      rest[offset++] = normal.getY(i);
      rest[offset++] = normal.getZ(i);
    }
    const stream = new THREE.InterleavedBuffer(data, 6).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(stream, 3, 0));
    geometry.setAttribute("normal", new THREE.InterleavedBufferAttribute(stream, 3, 3));
    return stream;
  });
  const occlusion = createOcclusion();
  let last = -Infinity;
  let lastAspect = 0;
  let lastSpan = 0;
  let lastDepth = 0;
  let lastValid = -Infinity;
  let lastResult = -Infinity;
  let interval = 70;
  let misses = 0;
  let centerX = 0, centerY = 0;
  const indices = [11, 12, 13, 14, 23, 24];

  function resetTracking() {
    last = lastValid = lastResult = -Infinity;
    lastSpan = lastDepth = misses = 0;
    interval = 70;
    occlusion.reset();
  }

  function observe(sample: Observation, aspect: number, videoAspect: number, received: number) {
    const { landmarks: points, world, time } = sample;
    if (time <= last) return;
    // Capture time controls pose smoothing. Arrival time controls visibility.
    // The inference itself can take longer than a frame on slower devices.
    if (Number.isFinite(lastResult)) {
      interval += 0.25 * (Math.min(600, received - lastResult) - interval);
    }
    lastResult = received;
    misses++;
    if (!points || points.length < 25 || !Number.isFinite(videoAspect) || videoAspect <= 0) return;
    const left = points[11], right = points[12];
    const width = Math.max(aspect, videoAspect);
    const height = width / videoAspect;
    const dx = (left.x - right.x) * width, dy = (right.y - left.y) * height;
    const projected = Math.hypot(dx, dy);
    const recent = received - lastValid < 1100 && Math.abs(lastAspect - aspect) < 0.05;
    // One shoulder can be hidden by the other. The sign of dx distinguishes
    // front from back and must survive the entire trip through profile.
    if (Math.max(left.visibility, right.visibility) < (recent ? 0.30 : 0.52) ||
        (Math.min(left.visibility, right.visibility) < 0.12 && !recent &&
          Math.max(points[23].visibility, points[24].visibility) < 0.45)) return;

    const metric = world && world.length >= 25 ? world : undefined;
    const depth = metric ?? points;
    const dz = depth[12].z - depth[11].z;
    const across = metric ? Math.hypot(metric[11].x - metric[12].x, metric[11].y - metric[12].y)
      : projected / width;
    const length = Math.max(0.001, Math.hypot(across, dz));
    const cosine = across / length;
    const profile = 1 - THREE.MathUtils.smoothstep(
      recent ? Math.min(cosine, projected / lastSpan) : cosine, 0.28, 0.72,
    );
    // At profile, dividing the projected width by cos(yaw) is ill-conditioned.
    // Estimate scale from shoulder-to-hip distance, or hold it if hips are cropped.
    const spine = Math.hypot(
      (left.x + right.x - points[23].x - points[24].x) * width,
      (left.y + right.y - points[23].y - points[24].y) * height,
    ) * 0.5;
    const hipsVisible = Math.max(points[23].visibility, points[24].visibility) > 0.5;
    const reference = hipsVisible && spine > 0.09 ? spine * (0.38 / 0.52)
      : recent ? lastSpan : Math.hypot(projected, (right.z - left.z) * width);
    const stable = recent ? THREE.MathUtils.lerp(lastSpan, reference, 0.22) : reference;
    const span = Math.max(projected, THREE.MathUtils.lerp(projected / Math.max(cosine, 0.28), stable, profile));
    if (!Number.isFinite(span) || span < (recent ? 0.048 : 0.065)) return;
    const midX = (left.x + right.x - 1) * width * 0.5;
    const midY = (1 - left.y - right.y) * height * 0.5;
    // Reject a single implausible jump, e.g. when a palm hides a shoulder.
    if (recent && misses === 1 && time - last < 170 &&
        (Math.hypot(midX - centerX, midY - centerY) > lastSpan * 0.65 ||
          span / lastSpan > 1.48 || span / lastSpan < 0.66)) return;
    const sign = recent && Math.abs(dz) < 0.15 * length ? Math.sign(lastDepth) : Math.sign(dz);
    const shoulderDepth = (sign || 1) * Math.sqrt(Math.max(0, span * span - projected * projected));
    const scale = metric ? span / Math.max(0.18, length) : width;
    const midZ = (depth[11].z + depth[12].z) * 0.5;
    for (let i = 0; i < indices.length; ++i) {
      const id = indices[i], p = points[id];
      const limit = span * 1.1;
      pose[i * 4] = (p.x - 0.5) * width;
      pose[i * 4 + 1] = (0.5 - p.y) * height;
      pose[i * 4 + 2] = i < 2 ? shoulderDepth * (0.5 - i)
        : THREE.MathUtils.clamp((midZ - depth[id].z) * scale, -limit, limit);
      pose[i * 4 + 3] = p.visibility;
    }
    if (!pose.every(Number.isFinite)) return;
    core.wearpack_observe(recent ? Math.min(0.2, (time - last) / 1000) : 1);
    misses = 0;
    centerX = midX;
    centerY = midY;
    lastValid = received;
    last = time;
    lastAspect = aspect;
    lastSpan = span;
    lastDepth = shoulderDepth;
    if (!recent) occlusion.reset();
    if (sample.mask) occlusion.updateMask(sample.mask, received);
    occlusion.updateJoints(points, aspect, width, height, span, shoulderDepth);
  }

  return {
    observe,
    resetTracking,
    occlusion,
    step(now: number, dt: number, size: number, offset: number) {
      // Tolerate dropped results, then fade out a lost track instead of flashing.
      const hold = THREE.MathUtils.clamp(interval * 3, 550, 1250);
      const timeout = misses < 2 ? Math.max(hold, 950) : hold;
      const presence = 1 - THREE.MathUtils.smoothstep(now - lastValid, timeout, timeout + 200);
      if (presence === 0) return false;
      core.wearpack_step(dt, size, offset);
      for (const stream of streams) stream.needsUpdate = true;
      occlusion.tick(now, presence);
      return true;
    },
  };
}

export async function loadWearpack(ar: boolean, signal: AbortSignal) {
  const [bytes, core] = await Promise.all([
    fetchAsset("wearpack-v4.glb", hashes.garment, signal),
    ar ? loadCore(signal) : undefined,
  ]);
  signal.throwIfAborted();
  const { scene: garment } = await new GLTFLoader().parseAsync(bytes, "/wp/");
  const parts: Part[] = [];
  const lettering: THREE.Texture[] = [];
  garment.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const part = node as Part;
    parts.push(part);
    part.frustumCulled = false;
    const { material } = part;
    if (material.name === "Wearpack | cotton") addCottonDetail(part);
    // V4 stores the back lettering in the fabric map and the name separately.
    if (material.map && (material.name === "Embroidery | name" || material.name === "Wearpack | cotton")) {
      lettering.push(material.map);
    }
    if (material.map) material.map.anisotropy = 4;
    if (material.name === "Embroidery | crest") {
      material.alphaTest = 0.35;
      material.transparent = false;
    }
  });

  const root = new THREE.Group();
  root.add(garment);
  const rig = core ? bindCore(core, parts) : undefined;
  if (rig) root.add(rig.occlusion.quad);
  else garment.position.y = -0.35;

  return {
    root,
    observe: rig?.observe,
    resetTracking: rig?.resetTracking,
    fit(now: number, dt: number, size: number, offset: number, mirror: boolean) {
      for (const label of lettering) {
        label.repeat.x = mirror ? -1 : 1;
        label.offset.x = mirror ? 1 : 0;
      }
      return rig?.step(now, dt, size, offset) ?? true;
    },
    dispose() {
      rig?.occlusion.dispose();
      for (const { geometry, material } of parts) {
        geometry.dispose();
        const image = material.map?.image;
        if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) image.close();
        material.map?.dispose();
        material.normalMap?.dispose();
        material.dispose();
      }
    },
  };
}

// Use a small, infrequent luminance sample rather than uploading the HD video
// as a WebGL texture. Smooth both exposure and direction to avoid flicker.
export function studioLights(scene: THREE.Scene, ar: boolean) {
  const fill = new THREE.HemisphereLight(0xf7faff, 0xd7deef, 1.65);
  const key = new THREE.DirectionalLight(0xfff4e5, 2.15);
  key.position.set(-2, 3, 3);
  const rim = new THREE.DirectionalLight(0xe0eeff, 1.55);
  rim.position.set(2, 2, -2);
  scene.add(fill, key, rim);
  const sample = ar ? document.createElement("canvas") : undefined;
  if (sample) sample.width = sample.height = 8;
  const ctx = sample?.getContext("2d", { willReadFrequently: true });
  let last = 0;
  return (video: HTMLVideoElement, now: number) => {
    if (!ctx || now - last < 450 || video.readyState < 2) return;
    last = now;
    ctx.drawImage(video, 0, 0, 8, 8);
    const { data } = ctx.getImageData(0, 0, 8, 8);
    let left = 0, right = 0;
    for (let i = 0; i < data.length; i += 4) {
      const light = (data[i] + 2 * data[i + 1] + data[i + 2]) / (4 * 255 * 32);
      if (i % 32 < 16) left += light;
      else right += light;
    }
    const brightness = THREE.MathUtils.clamp((left + right) * 0.8 + 0.18, 0.42, 1.25);
    fill.intensity += (1.65 * brightness - fill.intensity) * 0.36;
    key.intensity += (2.15 * brightness - key.intensity) * 0.36;
    key.position.x += (THREE.MathUtils.clamp((right - left) * 9 - 0.4, -3, 3) - key.position.x) * 0.36;
  };
}
