import { useEffect, useRef, useState } from 'react';
import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { ClothSimParams, UpperBodyPose, Vec3Tuple } from '../types/vto';

export const DEFAULT_POSE: UpperBodyPose = {
  leftShoulder: { x: 0.21, y: 0.25, z: 0.0 },
  rightShoulder: { x: -0.21, y: 0.25, z: 0.0 },
  leftElbow: { x: 0.35, y: 0.02, z: 0.02 },
  rightElbow: { x: -0.35, y: 0.02, z: 0.02 },
  leftHip: { x: 0.14, y: -0.31, z: 0.0 },
  rightHip: { x: -0.14, y: -0.31, z: 0.0 },
  confidence: 1,
  source: 'demo',
};

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const CAM_Z = 1.35;
const CAM_FOV_RAD = (42 * Math.PI) / 180;
const HALF_H = CAM_Z * Math.tan(CAM_FOV_RAD * 0.5);

/**
 * Projects a MediaPipe normalized landmark (accounting for CSS object-fit: cover crop)
 * into Three.js camera world space at z=0.
 */
function landmarkToScreenWorld(
  lm: NormalizedLandmark,
  videoW: number,
  videoH: number,
  viewW: number,
  viewH: number,
): Vec3Tuple {
  const viewAspect = Math.max(0.25, viewW / Math.max(1, viewH));
  const videoAspect = Math.max(0.25, videoW / Math.max(1, videoH));
  const halfW = HALF_H * viewAspect;

  let sx = lm.x;
  let sy = lm.y;
  if (videoAspect > viewAspect) {
    const scale = videoAspect / viewAspect;
    sx = (lm.x - 0.5) * scale + 0.5;
  } else {
    const scale = viewAspect / videoAspect;
    sy = (lm.y - 0.5) * scale + 0.5;
  }

  const ndcX = (sx - 0.5) * 2.0;
  const ndcY = (0.5 - sy) * 2.0;

  return {
    x: ndcX * halfW,
    y: ndcY * HALF_H,
    z: 0,
  };
}

/**
 * Builds a pitch-stabilized UpperBodyPose from MediaPipe landmarks:
 * - Removes MediaPipe's noisy forward shoulder-vs-hip Z bias (which caused the shirt
 *   to pitch forward and expose the back collar over the neck).
 * - Preserves natural left/right yaw rotation cleanly via relative shoulder Z.
 * - Synthesizes anatomically proportioned hips automatically when hips are cropped
 *   below the mobile camera frame.
 */
function buildStabilizedCameraPose(
  lms: NormalizedLandmark[],
  videoW: number,
  videoH: number,
  viewW: number,
  viewH: number,
): UpperBodyPose {
  const lmLs = lms[11];
  const lmRs = lms[12];
  const lmLe = lms[13];
  const lmRe = lms[14];
  const lmLh = lms[23];
  const lmRh = lms[24];

  const ls = landmarkToScreenWorld(lmLs, videoW, videoH, viewW, viewH);
  const rs = landmarkToScreenWorld(lmRs, videoW, videoH, viewW, viewH);

  // Relative yaw depth only (centered at z=0 so torso never pitches forward toward camera)
  const shoulderZDelta = ((lmRs.z ?? 0) - (lmLs.z ?? 0)) * 0.25;
  const yawZ = Math.max(-0.12, Math.min(0.12, shoulderZDelta));
  ls.z = yawZ;
  rs.z = -yawZ;

  const sMidX = 0.5 * (ls.x + rs.x);
  const sMidY = 0.5 * (ls.y + rs.y);
  const dx = ls.x - rs.x;
  const dy = ls.y - rs.y;
  const shoulderSpan = Math.max(0.16, Math.hypot(dx, dy));

  // Perpendicular downward torso axis in 2D screen plane
  const ux = dx / shoulderSpan;
  const uy = dy / shoulderSpan;
  const downX = uy;
  const downY = -ux;

  // Check if real hips are reliably inside the camera frame
  const hipsVisible =
    (lmLh.visibility ?? 0) > 0.48 &&
    (lmRh.visibility ?? 0) > 0.48 &&
    lmLh.y < 0.96 &&
    lmRh.y < 0.96;

  let lh: Vec3Tuple;
  let rh: Vec3Tuple;
  if (hipsVisible) {
    lh = landmarkToScreenWorld(lmLh, videoW, videoH, viewW, viewH);
    rh = landmarkToScreenWorld(lmRh, videoW, videoH, viewW, viewH);
    lh.z = yawZ * 0.35;
    rh.z = -yawZ * 0.35;
  } else {
    const torsoLen = shoulderSpan * 1.32;
    const hipHalf = shoulderSpan * 0.33;
    const hipMidX = sMidX + downX * torsoLen;
    const hipMidY = sMidY + downY * torsoLen;
    lh = { x: hipMidX + ux * hipHalf, y: hipMidY + uy * hipHalf, z: yawZ * 0.35 };
    rh = { x: hipMidX - ux * hipHalf, y: hipMidY - uy * hipHalf, z: -yawZ * 0.35 };
  }

  // Guard elbows when off-screen at edges of frame
  const leftElbowOk =
    (lmLe.visibility ?? 0) > 0.38 && lmLe.x > 0.02 && lmLe.x < 0.98 && lmLe.y < 0.98;
  const rightElbowOk =
    (lmRe.visibility ?? 0) > 0.38 && lmRe.x > 0.02 && lmRe.x < 0.98 && lmRe.y < 0.98;

  const armLen = shoulderSpan * 0.72;
  const le = leftElbowOk
    ? landmarkToScreenWorld(lmLe, videoW, videoH, viewW, viewH)
    : {
        x: ls.x + (ux * 0.45 + downX * 0.89) * armLen,
        y: ls.y + (uy * 0.45 + downY * 0.89) * armLen,
        z: ls.z + 0.02,
      };
  const re = rightElbowOk
    ? landmarkToScreenWorld(lmRe, videoW, videoH, viewW, viewH)
    : {
        x: rs.x + (-ux * 0.45 + downX * 0.89) * armLen,
        y: rs.y + (-uy * 0.45 + downY * 0.89) * armLen,
        z: rs.z + 0.02,
      };

  if (leftElbowOk) {
    le.z = Math.max(-0.15, Math.min(0.15, ((lmLs.z ?? 0) - (lmLe.z ?? 0)) * 0.18 + ls.z));
  }
  if (rightElbowOk) {
    re.z = Math.max(-0.15, Math.min(0.15, ((lmRs.z ?? 0) - (lmRe.z ?? 0)) * 0.18 + rs.z));
  }

  return {
    leftShoulder: ls,
    rightShoulder: rs,
    leftElbow: le,
    rightElbow: re,
    leftHip: lh,
    rightHip: rh,
    confidence: Math.min(lmLs.visibility ?? 1, lmRs.visibility ?? 1),
    source: 'camera',
  };
}

function computeDemoPose(motion: ClothSimParams['demoMotion'], t: number): UpperBodyPose {
  if (motion === 'idle') {
    const sway = Math.sin(t * 1.4) * 0.014;
    return {
      ...DEFAULT_POSE,
      leftShoulder: { x: 0.21, y: 0.25 + sway * 0.25, z: 0.0 },
      rightShoulder: { x: -0.21, y: 0.25 - sway * 0.25, z: 0.0 },
      leftElbow: { x: 0.35 + sway, y: 0.02, z: 0.02 },
      rightElbow: { x: -0.35 + sway, y: 0.02, z: 0.02 },
    };
  }

  if (motion === 'wave') {
    const raise = 0.5 + 0.5 * Math.sin(t * 2.6);
    const wave = Math.sin(t * 5.2) * 0.08;
    return {
      leftShoulder: { x: 0.21, y: 0.25 + raise * 0.03, z: 0.01 },
      rightShoulder: { x: -0.21, y: 0.24, z: -0.01 },
      leftElbow: { x: 0.36 + wave * 0.4, y: 0.03 + raise * 0.34, z: 0.08 },
      rightElbow: { x: -0.34, y: 0.01, z: 0.02 },
      leftHip: { x: 0.14, y: -0.31, z: 0.0 },
      rightHip: { x: -0.14, y: -0.31, z: 0.0 },
      confidence: 1,
      source: 'demo',
    };
  }

  if (motion === 'twist') {
    const yaw = Math.sin(t * 1.8) * 0.45;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return {
      leftShoulder: { x: 0.21 * c, y: 0.25, z: -0.21 * s },
      rightShoulder: { x: -0.21 * c, y: 0.25, z: 0.21 * s },
      leftElbow: { x: 0.35 * c + 0.04 * s, y: 0.02, z: -0.35 * s + 0.04 },
      rightElbow: { x: -0.35 * c + 0.04 * s, y: 0.02, z: 0.35 * s + 0.04 },
      leftHip: { x: 0.14 * Math.cos(yaw * 0.35), y: -0.31, z: -0.14 * Math.sin(yaw * 0.35) },
      rightHip: { x: -0.14 * Math.cos(yaw * 0.35), y: -0.31, z: 0.14 * Math.sin(yaw * 0.35) },
      confidence: 1,
      source: 'demo',
    };
  }

  const reach = 0.5 + 0.5 * Math.sin(t * 2.1);
  return {
    leftShoulder: { x: 0.21, y: 0.25 + reach * 0.025, z: 0.02 },
    rightShoulder: { x: -0.21, y: 0.25 + reach * 0.025, z: 0.02 },
    leftElbow: { x: 0.36, y: 0.04 + reach * 0.28, z: 0.04 + reach * 0.14 },
    rightElbow: { x: -0.36, y: 0.04 + reach * 0.28, z: 0.04 + reach * 0.14 },
    leftHip: { x: 0.14, y: -0.31, z: -0.02 },
    rightHip: { x: -0.14, y: -0.31, z: -0.02 },
    confidence: 1,
    source: 'demo',
  };
}

export function usePoseTracker(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  params: ClothSimParams,
) {
  const poseRef = useRef<UpperBodyPose>(DEFAULT_POSE);
  const [poseStatus, setPoseStatus] = useState<string>('Demo Rig 3D Aktif');
  const [poseError, setPoseError] = useState<string | null>(null);

  useEffect(() => {
    if (params.cameraActive) return;

    let rafId = 0;
    const t0 = performance.now();
    setPoseStatus(`Demo 3D: ${params.demoMotion.toUpperCase()}`);

    const tick = (now: number) => {
      const elapsed = (now - t0) * 0.001;
      poseRef.current = computeDemoPose(params.demoMotion, elapsed);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [params.cameraActive, params.demoMotion]);

  useEffect(() => {
    if (!params.cameraActive) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let landmarker: PoseLandmarker | null = null;
    let rafId = 0;
    let lastVideoTime = -1;

    async function startCameraAndPose() {
      setPoseError(null);
      setPoseStatus('Mengakses kamera...');

      if (!navigator.mediaDevices?.getUserMedia) {
        setPoseError('Browser tidak mendukung akses kamera (gunakan HTTPS/localhost).');
        setPoseStatus('Kamera tidak tersedia');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        setPoseStatus('Memuat model MediaPipe Pose...');
        const vision = await import('@mediapipe/tasks-vision');

        const wasmBases = [
          '/mediapipe-wasm',
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
        ];
        let fileset: Awaited<ReturnType<typeof vision.FilesetResolver.forVisionTasks>> | null = null;
        for (const base of wasmBases) {
          try {
            fileset = await vision.FilesetResolver.forVisionTasks(base);
            break;
          } catch {
            // try next WASM source
          }
        }
        if (!fileset) {
          throw new Error('Gagal menginisialisasi MediaPipe WASM fileset.');
        }

        const createWithDelegate = async (delegate: 'GPU' | 'CPU') =>
          vision.PoseLandmarker.createFromOptions(fileset!, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate,
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
            outputSegmentationMasks: false,
          });

        try {
          landmarker = await createWithDelegate('GPU');
        } catch {
          landmarker = await createWithDelegate('CPU');
        }

        if (cancelled) {
          landmarker.close();
          return;
        }

        setPoseStatus('Tracking Pose Live (MediaPipe)');

        const detectLoop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2 && landmarker && v.currentTime !== lastVideoTime) {
            lastVideoTime = v.currentTime;
            const res = landmarker.detectForVideo(v, performance.now());
            const lms = res.landmarks?.[0];
            if (lms && lms.length >= 25) {
              const conf = Math.min(lms[11].visibility ?? 1, lms[12].visibility ?? 1);
              const vw = v.videoWidth || 640;
              const vh = v.videoHeight || 480;
              const cw = v.clientWidth || vw;
              const ch = v.clientHeight || vh;

              if (conf > 0.35) {
                poseRef.current = buildStabilizedCameraPose(lms, vw, vh, cw, ch);
              }
            }
          }
          rafId = requestAnimationFrame(detectLoop);
        };
        rafId = requestAnimationFrame(detectLoop);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memulai pose tracking.';
        setPoseError(msg);
        setPoseStatus('Fallback ke Demo 3D');
      }
    }

    startCameraAndPose();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (landmarker) {
        try {
          landmarker.close();
        } catch {
          // ignore close errors
        }
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [params.cameraActive, videoRef]);

  return { poseRef, poseStatus, poseError };
}
