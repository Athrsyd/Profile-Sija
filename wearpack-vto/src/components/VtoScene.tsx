import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ClothSimParams, UpperBodyPose, VtoPerfMetrics } from '../types/vto';
import type { WearpackWasmBridge } from '../wasm/wearpackWasm';
import { WearpackMesh } from './WearpackMesh';

interface VtoSceneProps {
  wasm: WearpackWasmBridge;
  poseRef: React.MutableRefObject<UpperBodyPose>;
  params: ClothSimParams;
  showJoints: boolean;
  orbitYawRef: React.MutableRefObject<number>;
  orbitPitchRef: React.MutableRefObject<number>;
  orbitZoomRef: React.MutableRefObject<number>;
  onMetrics: (metrics: VtoPerfMetrics) => void;
}

/**
 * Depth-only invisible AR occluder representing the wearer's real neck and upper chest core.
 * Rendered at renderOrder=-1 with colorWrite=false so the back inner collar and back yoke
 * behind the user's real neck are naturally hidden by WebGL depth buffering.
 */
function ArBodyDepthOccluder({
  poseRef,
  active,
}: {
  poseRef: React.MutableRefObject<UpperBodyPose>;
  active: boolean;
}) {
  const neckRef = useRef<THREE.Mesh>(null);
  const chestRef = useRef<THREE.Mesh>(null);

  const neckGeo = useMemo(() => new THREE.CylinderGeometry(0.068, 0.082, 0.24, 18, 1, false), []);
  const chestGeo = useMemo(() => new THREE.CylinderGeometry(0.142, 0.125, 0.48, 20, 1, false), []);
  const depthMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: true,
        depthTest: true,
        side: THREE.FrontSide,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      neckGeo.dispose();
      chestGeo.dispose();
      depthMat.dispose();
    };
  }, [neckGeo, chestGeo, depthMat]);

  const tmp = useMemo(
    () => ({
      ls: new THREE.Vector3(),
      rs: new THREE.Vector3(),
      lh: new THREE.Vector3(),
      rh: new THREE.Vector3(),
      sMid: new THREE.Vector3(),
      hMid: new THREE.Vector3(),
      xAxis: new THREE.Vector3(),
      yAxis: new THREE.Vector3(),
      zAxis: new THREE.Vector3(),
      basis: new THREE.Matrix4(),
      quat: new THREE.Quaternion(),
    }),
    [],
  );

  useFrame(() => {
    if (!active) return;
    const p = poseRef.current;
    tmp.ls.set(p.leftShoulder.x, p.leftShoulder.y, p.leftShoulder.z);
    tmp.rs.set(p.rightShoulder.x, p.rightShoulder.y, p.rightShoulder.z);
    tmp.lh.set(p.leftHip.x, p.leftHip.y, p.leftHip.z);
    tmp.rh.set(p.rightHip.x, p.rightHip.y, p.rightHip.z);

    tmp.sMid.copy(tmp.ls).add(tmp.rs).multiplyScalar(0.5);
    tmp.hMid.copy(tmp.lh).add(tmp.rh).multiplyScalar(0.5);

    const shoulderSpan = Math.max(0.18, tmp.ls.distanceTo(tmp.rs));
    const torsoLen = Math.max(0.20, tmp.sMid.distanceTo(tmp.hMid));
    const sx = THREE.MathUtils.clamp(shoulderSpan / 0.42, 0.6, 1.75);
    const sy = THREE.MathUtils.clamp(torsoLen / 0.56, 0.6, 1.75);
    const sz = 0.55 * sx + 0.45 * sy;

    tmp.yAxis.copy(tmp.sMid).sub(tmp.hMid).normalize();
    tmp.xAxis.copy(tmp.ls).sub(tmp.rs);
    tmp.zAxis.crossVectors(tmp.xAxis, tmp.yAxis).normalize();
    tmp.xAxis.crossVectors(tmp.yAxis, tmp.zAxis).normalize();
    tmp.basis.makeBasis(tmp.xAxis, tmp.yAxis, tmp.zAxis);
    tmp.quat.setFromRotationMatrix(tmp.basis);

    if (neckRef.current) {
      neckRef.current.position
        .copy(tmp.sMid)
        .addScaledVector(tmp.yAxis, 0.085 * sy);
      neckRef.current.quaternion.copy(tmp.quat);
      neckRef.current.scale.set(sx, sy, sz);
    }

    if (chestRef.current) {
      chestRef.current.position
        .copy(tmp.sMid)
        .addScaledVector(tmp.yAxis, -0.24 * sy);
      chestRef.current.quaternion.copy(tmp.quat);
      chestRef.current.scale.set(sx, sy, sz * 0.55);
    }
  });

  if (!active) return null;

  return (
    <group>
      <mesh
        ref={neckRef}
        geometry={neckGeo}
        material={depthMat}
        renderOrder={-1}
        frustumCulled={false}
      />
      <mesh
        ref={chestRef}
        geometry={chestGeo}
        material={depthMat}
        renderOrder={-1}
        frustumCulled={false}
      />
    </group>
  );
}

/**
 * Renders lightweight 3D joint spheres & torso skeleton rig for alignment verification,
 * with deterministic .dispose() cleanup on unmount.
 */
function PoseSkeletonRig({
  poseRef,
  visible,
}: {
  poseRef: React.MutableRefObject<UpperBodyPose>;
  visible: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const sphereGeo = useMemo(() => new THREE.SphereGeometry(0.018, 12, 10), []);
  const jointMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.9,
      }),
    [],
  );
  const lineGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
    return g;
  }, []);
  const lineMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.75,
      }),
    [],
  );
  const lineObj = useMemo(() => new THREE.LineSegments(lineGeo, lineMat), [lineGeo, lineMat]);

  useEffect(() => {
    return () => {
      sphereGeo.dispose();
      jointMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
    };
  }, [sphereGeo, jointMat, lineGeo, lineMat]);

  const jointRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    if (!visible) return;
    const p = poseRef.current;
    const pts = [
      p.leftShoulder,
      p.rightShoulder,
      p.leftElbow,
      p.rightElbow,
      p.leftHip,
      p.rightHip,
    ];
    for (let i = 0; i < pts.length; i += 1) {
      const m = jointRefs.current[i];
      if (m) {
        m.position.set(pts[i].x, pts[i].y, pts[i].z);
      }
    }

    const posAttr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const segments: Array<[typeof p.leftShoulder, typeof p.rightShoulder]> = [
      [p.leftShoulder, p.rightShoulder],
      [p.leftShoulder, p.leftElbow],
      [p.rightShoulder, p.rightElbow],
      [p.leftShoulder, p.leftHip],
      [p.rightShoulder, p.rightHip],
      [p.leftHip, p.rightHip],
    ];
    let offset = 0;
    for (const [a, b] of segments) {
      arr[offset++] = a.x;
      arr[offset++] = a.y;
      arr[offset++] = a.z;
      arr[offset++] = b.x;
      arr[offset++] = b.y;
      arr[offset++] = b.z;
    }
    posAttr.needsUpdate = true;
  });

  if (!visible) return null;

  return (
    <group ref={groupRef}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            jointRefs.current[i] = el;
          }}
          geometry={sphereGeo}
          material={jointMat}
        />
      ))}
      <primitive object={lineObj} />
    </group>
  );
}

function RigContainer({
  wasm,
  poseRef,
  params,
  showJoints,
  orbitYawRef,
  orbitPitchRef,
  orbitZoomRef,
  onMetrics,
}: VtoSceneProps) {
  const rigRef = useRef<THREE.Group>(null);

  useFrame(({ camera }) => {
    const g = rigRef.current;
    if (g) {
      if (params.cameraActive) {
        g.rotation.set(0, 0, 0);
        camera.position.set(0, 0, 1.35);
      } else {
        g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, orbitYawRef.current, 0.14);
        g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, orbitPitchRef.current, 0.14);
        camera.position.set(0, 0.02, THREE.MathUtils.lerp(camera.position.z, orbitZoomRef.current, 0.14));
      }
      camera.lookAt(0, 0, 0);
    }
  });

  return (
    <group ref={rigRef}>
      <ArBodyDepthOccluder poseRef={poseRef} active={params.cameraActive} />
      <WearpackMesh wasm={wasm} poseRef={poseRef} params={params} onMetrics={onMetrics} />
      <PoseSkeletonRig poseRef={poseRef} visible={showJoints} />
    </group>
  );
}

export function VtoScene(props: VtoSceneProps) {
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (props.params.cameraActive) return;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || props.params.cameraActive) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    props.orbitYawRef.current += dx * 0.01;
    props.orbitPitchRef.current = THREE.MathUtils.clamp(
      props.orbitPitchRef.current + dy * 0.008,
      -0.65,
      0.65,
    );
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (props.params.cameraActive) return;
    props.orbitZoomRef.current = THREE.MathUtils.clamp(
      props.orbitZoomRef.current + e.deltaY * 0.0012,
      0.75,
      2.2,
    );
  };

  const canvasClass =
    props.params.cameraActive && props.params.mirrorCamera
      ? 'vto-canvas-layer mirrored'
      : 'vto-canvas-layer';

  return (
    <div
      className={canvasClass}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.02, 1.35], fov: 42, near: 0.05, far: 15 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.06;
        }}
      >
        <ambientLight intensity={0.78} />
        <hemisphereLight args={['#dce8ff', '#283244', 0.65]} />
        <directionalLight position={[1.8, 2.4, 2.8]} intensity={1.75} color="#fff7ed" />
        <directionalLight position={[-2.0, 1.0, -1.8]} intensity={0.85} color="#93c5fd" />
        <RigContainer {...props} />
      </Canvas>
    </div>
  );
}
