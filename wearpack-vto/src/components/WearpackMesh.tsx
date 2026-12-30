import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createWearpackAtlas } from '../textures/wearpackAtlas';
import type { ClothSimParams, UpperBodyPose, VtoPerfMetrics } from '../types/vto';
import type { WearpackWasmBridge } from '../wasm/wearpackWasm';

interface WearpackMeshProps {
  wasm: WearpackWasmBridge;
  poseRef: React.MutableRefObject<UpperBodyPose>;
  params: ClothSimParams;
  onMetrics?: (metrics: VtoPerfMetrics) => void;
}

/**
 * Declarative R3F component wrapping our zero-copy Rust WASM procedural
 * Wearpack geometry + Verlet cloth physics + strict GPU resource disposal.
 */
export function WearpackMesh({ wasm, poseRef, params, onMetrics }: WearpackMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const fpsAccumRef = useRef({ frames: 0, elapsed: 0, wasmMsSum: 0 });

  // Build procedural texture atlas cleanly in memory; re-built only if resolution changes
  const atlas = useMemo(() => createWearpackAtlas(params.atlasResolution), [params.atlasResolution]);

  // Build Three.js BufferGeometry backed directly by WASM linear memory typed views
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();

    const posAttr = new THREE.BufferAttribute(wasm.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);

    const normAttr = new THREE.BufferAttribute(wasm.normals, 3);
    normAttr.setUsage(THREE.DynamicDrawUsage);

    const uvAttr = new THREE.BufferAttribute(wasm.uvs, 2);
    const idxAttr = new THREE.BufferAttribute(wasm.indices, 1);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setIndex(idxAttr);
    geo.computeBoundingSphere();

    return geo;
  }, [wasm]);

  // Matte cotton drill workwear PBR material
  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: atlas.albedoMap,
      bumpMap: atlas.bumpMap,
      bumpScale: 0.0018,
      roughness: 0.84,
      metalness: 0.03,
      side: THREE.DoubleSide,
      wireframe: params.wireframe,
    });
  }, [atlas, params.wireframe]);

  // Explicit GPU memory garbage collection on resource swap or unmount
  useEffect(() => {
    return () => {
      atlas.dispose();
    };
  }, [atlas]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.033);
    const t0 = performance.now();

    wasm.setPose(poseRef.current, params.poseSmoothing);
    wasm.step(dt, params.windStrength, params.clothStiffness);

    const wasmElapsed = performance.now() - t0;

    // Zero-copy refresh: only rebind array reference if WASM memory buffer grew
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const curPos = wasm.positions;
    const curNorm = wasm.normals;

    if (posAttr.array !== curPos) {
      posAttr.array = curPos;
    }
    if (normAttr.array !== curNorm) {
      normAttr.array = curNorm;
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    if (onMetrics) {
      const acc = fpsAccumRef.current;
      acc.frames += 1;
      acc.elapsed += delta;
      acc.wasmMsSum += wasmElapsed;

      if (acc.elapsed >= 0.5) {
        onMetrics({
          fps: Math.round(acc.frames / acc.elapsed),
          wasmStepMs: Number((acc.wasmMsSum / acc.frames).toFixed(3)),
          vertexCount: wasm.vertexCount,
          triangleCount: Math.round(wasm.indexCount / 3),
          wasmBytes: wasm.wasmBytes,
        });
        acc.frames = 0;
        acc.elapsed = 0;
        acc.wasmMsSum = 0;
      }
    }
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      renderOrder={1}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
    />
  );
}
