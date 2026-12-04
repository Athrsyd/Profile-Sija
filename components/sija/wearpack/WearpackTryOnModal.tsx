"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  Box,
  Camera,
  Check,
  Download,
  FlipHorizontal2,
  Loader2,
  Minus,
  MoveDown,
  MoveUp,
  Plus,
  RefreshCw,
  RotateCw,
  Scan,
  SwitchCamera,
  X,
} from "lucide-react";
import { createSijaWearpackRig, type WearpackRig } from "./wearpackModel";

type ViewMode = "ar" | "studio";
type ArStatus = "idle" | "loading-camera" | "loading-ai" | "searching" | "tracking" | "error";
type SizeKey = "S" | "M" | "L" | "XL";

const SIZE_SCALES: Record<SizeKey, number> = {
  S: 0.92,
  M: 1.04,
  L: 1.16,
  XL: 1.28,
};

const MEDIAPIPE_WASM_URLS = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm",
  "https://unpkg.com/@mediapipe/tasks-vision@1.3.0/wasm",
];

const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

interface PoseLandmarkerInstance {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number,
  ) => {
    landmarks?: PoseLandmark[][];
    worldLandmarks?: PoseLandmark[][];
  };
  close: () => void;
}

export interface WearpackTryOnModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Maps a normalized MediaPipe video landmark (0..1) into stage-normalized coordinates (0..1)
 * matching CSS `object-cover` cropping identically.
 */
function mapVideoToStage(
  nx: number,
  ny: number,
  videoW: number,
  videoH: number,
  stageW: number,
  stageH: number,
) {
  const videoAspect = videoW / Math.max(1, videoH);
  const stageAspect = stageW / Math.max(1, stageH);

  let sx = nx;
  let sy = ny;

  if (videoAspect > stageAspect) {
    const scaleX = videoAspect / stageAspect;
    sx = (nx - 0.5) * scaleX + 0.5;
  } else {
    const scaleY = stageAspect / videoAspect;
    sy = (ny - 0.5) * scaleY + 0.5;
  }

  return { x: sx, y: sy };
}

export default function WearpackTryOnModal({
  isOpen,
  onClose,
}: WearpackTryOnModalProps) {
  const [mode, setMode] = useState<ViewMode>("ar");
  const [arStatus, setArStatus] = useState<ArStatus>("loading-camera");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sizeKey, setSizeKey] = useState<SizeKey>("M");
  const [yOffset, setYOffset] = useState<number>(0);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [studioZoom, setStudioZoom] = useState<number>(1);
  const [captureNotice, setCaptureNotice] = useState<boolean>(false);
  const [retryToken, setRetryToken] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs synced with React state for zero-restart 60fps animation loop access
  const modeRef = useRef<ViewMode>(mode);
  const sizeScaleRef = useRef<number>(SIZE_SCALES[sizeKey]);
  const yOffsetRef = useRef<number>(yOffset);
  const showSkeletonRef = useRef<boolean>(showSkeleton);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const studioZoomRef = useRef<number>(studioZoom);
  const arStatusRef = useRef<ArStatus>(arStatus);

  // Interactive 360° Studio orbit state
  const orbitRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    rotY: 0.24,
    rotX: 0.06,
    targetRotY: 0.24,
    targetRotX: 0.06,
  });

  // Smoothed MediaPipe AR pose state
  const smoothPoseRef = useRef({
    initialized: false,
    visible: false,
    lostFrames: 0,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    leftArmZ: 0.34,
    rightArmZ: -0.34,
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    sizeScaleRef.current = SIZE_SCALES[sizeKey];
  }, [sizeKey]);

  useEffect(() => {
    yOffsetRef.current = yOffset;
  }, [yOffset]);

  useEffect(() => {
    showSkeletonRef.current = showSkeleton;
  }, [showSkeleton]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    studioZoomRef.current = studioZoom;
  }, [studioZoom]);

  const updateArStatus = useCallback((next: ArStatus) => {
    if (arStatusRef.current !== next) {
      arStatusRef.current = next;
      setArStatus(next);
    }
  }, []);

  // Lock body scroll & close on Escape while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Main Three.js HD Scene + MediaPipe PoseLandmarker lifecycle
  useEffect(() => {
    if (!isOpen) return;

    const stage = stageRef.current;
    const canvas = webglCanvasRef.current;
    const videoNode = videoRef.current;
    if (!stage || !canvas) return;

    let cancelled = false;
    let rafId = 0;
    let mediaStream: MediaStream | null = null;
    let landmarker: PoseLandmarkerInstance | null = null;
    let lastVideoTime = -1;

    // 1. Setup Three.js HD Renderer
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();

    // Camera positioned at z = 4.2 with natural 38° FOV for minimal lens distortion
    const cameraZ = 4.2;
    const fovDeg = 38;
    const camera = new THREE.PerspectiveCamera(fovDeg, 16 / 9, 0.1, 30);
    camera.position.set(0, 0, cameraZ);

    // 3-Point Studio + Natural Cloth Lighting
    const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0x263556, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.65);
    keyLight.position.set(2.4, 3.2, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcfe2ff, 0.85);
    fillLight.position.set(-3.0, 1.2, 2.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffb794, 0.7);
    rimLight.position.set(0, 2.2, -3.5);
    scene.add(rimLight);

    // Build HD 3D SIJA Wearpack Rig
    const rig: WearpackRig = createSijaWearpackRig();
    scene.add(rig.root);

    // Sync canvas & camera frustum with stage container dimensions
    const handleResize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      if (skeletonCanvasRef.current) {
        skeletonCanvasRef.current.width = w;
        skeletonCanvasRef.current.height = h;
      }
    };
    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(stage);

    // 2. Initialize Webcam + MediaPipe PoseLandmarker when in AR mode
    const initArPipeline = async () => {
      if (modeRef.current !== "ar") return;
      setErrorMessage(null);
      updateArStatus("loading-camera");
      smoothPoseRef.current.initialized = false;
      smoothPoseRef.current.visible = false;
      smoothPoseRef.current.lostFrames = 0;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMessage(
          "Browser ini belum mendukung akses kamera (pastikan berjalan di HTTPS atau localhost).",
        );
        updateArStatus("error");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaStream = stream;

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play();
        }
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Izin kamera ditolak. Aktifkan izin kamera di browser atau gunakan mode Lihat 3D 360°."
            : "Kamera tidak ditemukan atau sedang dipakai aplikasi lain. Kamu tetap bisa mencoba mode Lihat 3D 360°.";
        setErrorMessage(msg);
        updateArStatus("error");
        return;
      }

      if (cancelled) return;
      updateArStatus("loading-ai");

      try {
        const visionMod = await import("@mediapipe/tasks-vision");
        const { FilesetResolver, PoseLandmarker } = visionMod;

        let wasmFileset = null;
        for (const wasmBase of MEDIAPIPE_WASM_URLS) {
          try {
            wasmFileset = await FilesetResolver.forVisionTasks(wasmBase);
            break;
          } catch {
            // Try fallback CDN
          }
        }
        if (!wasmFileset) {
          throw new Error("Gagal memuat runtime WebAssembly MediaPipe.");
        }

        try {
          landmarker = (await PoseLandmarker.createFromOptions(wasmFileset, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          })) as unknown as PoseLandmarkerInstance;
        } catch {
          // Graceful fallback to CPU delegate if WebGL GPU delegate isn't supported
          landmarker = (await PoseLandmarker.createFromOptions(wasmFileset, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          })) as unknown as PoseLandmarkerInstance;
        }

        if (cancelled) {
          landmarker?.close();
          landmarker = null;
          return;
        }

        updateArStatus("searching");
      } catch (err) {
        if (cancelled) return;
        console.warn("MediaPipe init failed:", err);
        setErrorMessage(
          "Gagal memuat model MediaPipe Pose. Periksa koneksi internet lalu coba lagi, atau buka mode Lihat 3D 360°.",
        );
        updateArStatus("error");
      }
    };

    if (mode === "ar") {
      void initArPipeline();
    }

    // 3. Draw optional MediaPipe upper-body skeleton overlay
    const drawSkeleton = (
      landmarks: PoseLandmark[] | null,
      videoW: number,
      videoH: number,
      stageW: number,
      stageH: number,
    ) => {
      const skelCanvas = skeletonCanvasRef.current;
      if (!skelCanvas) return;
      const ctx = skelCanvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, skelCanvas.width, skelCanvas.height);
      if (!showSkeletonRef.current || !landmarks) return;

      const connections: [number, number][] = [
        [11, 12],
        [11, 13],
        [13, 15],
        [12, 14],
        [14, 16],
        [11, 23],
        [12, 24],
        [23, 24],
      ];

      ctx.strokeStyle = "#FF542E";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";

      connections.forEach(([aIdx, bIdx]) => {
        const a = landmarks[aIdx];
        const b = landmarks[bIdx];
        if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) return;
        const pa = mapVideoToStage(a.x, a.y, videoW, videoH, stageW, stageH);
        const pb = mapVideoToStage(b.x, b.y, videoW, videoH, stageW, stageH);
        ctx.beginPath();
        ctx.moveTo(pa.x * stageW, pa.y * stageH);
        ctx.lineTo(pb.x * stageW, pb.y * stageH);
        ctx.stroke();
      });

      [11, 12, 13, 14, 23, 24].forEach((idx) => {
        const lm = landmarks[idx];
        if (!lm || (lm.visibility ?? 1) < 0.35) return;
        const p = mapVideoToStage(lm.x, lm.y, videoW, videoH, stageW, stageH);
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#051329";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x * stageW, p.y * stageH, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    };

    // 4. Main 60fps render & tracking loop
    let prevTime = performance.now();

    const animate = (now: number) => {
      if (cancelled) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const stageRect = stage.getBoundingClientRect();
      const stageW = Math.max(1, stageRect.width);
      const stageH = Math.max(1, stageRect.height);

      if (modeRef.current === "studio") {
        // Clear skeleton in studio mode
        drawSkeleton(null, 1, 1, stageW, stageH);

        // Smooth turntable orbit in 360° Studio mode
        const orbit = orbitRef.current;
        if (!orbit.dragging && autoRotateRef.current) {
          orbit.targetRotY += dt * 0.55;
        }
        orbit.rotY = lerp(orbit.rotY, orbit.targetRotY, 0.14);
        orbit.rotX = lerp(orbit.rotX, orbit.targetRotX, 0.14);

        const zoomScale = 1.42 * studioZoomRef.current;
        rig.root.visible = true;
        rig.root.position.set(0, 0.58 * zoomScale, 0);
        rig.root.scale.set(zoomScale, zoomScale, zoomScale);
        rig.root.rotation.set(orbit.rotX, orbit.rotY, 0);
        rig.leftSleevePivot.rotation.set(0.05, 0, 0.32);
        rig.rightSleevePivot.rotation.set(0.05, 0, -0.32);

        renderer.render(scene, camera);
        return;
      }

      // AR MediaPipe Mode
      const videoEl = videoRef.current;
      const smooth = smoothPoseRef.current;

      if (
        landmarker &&
        videoEl &&
        videoEl.readyState >= 2 &&
        videoEl.videoWidth > 0 &&
        videoEl.currentTime !== lastVideoTime
      ) {
        lastVideoTime = videoEl.currentTime;
        const result = landmarker.detectForVideo(videoEl, now);
        const landmarks = result.landmarks?.[0];
        const worldLandmarks = result.worldLandmarks?.[0];

        drawSkeleton(landmarks ?? null, videoEl.videoWidth, videoEl.videoHeight, stageW, stageH);

        const leftShoulder = landmarks?.[11];
        const rightShoulder = landmarks?.[12];
        const hasShoulders =
          Boolean(leftShoulder && rightShoulder) &&
          (leftShoulder?.visibility ?? 1) > 0.38 &&
          (rightShoulder?.visibility ?? 1) > 0.38;

        if (hasShoulders && leftShoulder && rightShoulder) {
          smooth.lostFrames = 0;
          smooth.visible = true;
          updateArStatus("tracking");

          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;

          // Compute exact Three.js frustum dimensions at z = 0
          const frustumHeight = 2 * cameraZ * Math.tan((fovDeg * Math.PI) / 360);
          const frustumWidth = frustumHeight * (stageW / stageH);

          const toWorld = (lm: PoseLandmark) => {
            const st = mapVideoToStage(lm.x, lm.y, vw, vh, stageW, stageH);
            return new THREE.Vector2(
              (st.x - 0.5) * frustumWidth,
              (0.5 - st.y) * frustumHeight,
            );
          };

          const pL = toWorld(leftShoulder);
          const pR = toWorld(rightShoulder);

          // Mid-shoulder anchor in Three.js world units
          const midX = (pL.x + pR.x) * 0.5;
          const midY = (pL.y + pR.y) * 0.5;

          const shoulderDist = Math.max(0.18, pL.distanceTo(pR));
          const userScale = sizeScaleRef.current;

          // Wearpack rig local shoulder span is ~0.96 -> multiply slightly so fabric drapes over shoulders naturally
          const targetScaleX = shoulderDist * 1.24 * userScale;

          // Estimate vertical torso scale using hips when visible in frame, with smart proportional fallback
          const leftHip = landmarks?.[23];
          const rightHip = landmarks?.[24];
          let targetScaleY = targetScaleX * 1.02;
          if (
            leftHip &&
            rightHip &&
            (leftHip.visibility ?? 0) > 0.45 &&
            (rightHip.visibility ?? 0) > 0.45 &&
            leftHip.y < 0.96 &&
            rightHip.y < 0.96
          ) {
            const hL = toWorld(leftHip);
            const hR = toWorld(rightHip);
            const hipMid = new THREE.Vector2((hL.x + hR.x) * 0.5, (hL.y + hR.y) * 0.5);
            const torsoLen = Math.hypot(midX - hipMid.x, midY - hipMid.y);
            const measuredScaleY = clamp(torsoLen / 1.04, targetScaleX * 0.85, targetScaleX * 1.25);
            targetScaleY = lerp(targetScaleX * 1.02, measuredScaleY, 0.65);
          }

          const targetScaleZ = targetScaleX * 0.96;

          // Shoulder roll angle (unmirrored frame: pR is viewer-left -X, pL is viewer-right +X)
          const rawRoll = Math.atan2(pL.y - pR.y, pL.x - pR.x);
          const targetRotZ = clamp(rawRoll, -0.65, 0.65);

          // 3D Yaw & Pitch from MediaPipe metric worldLandmarks
          let targetRotY = 0;
          let targetRotX = 0;
          if (worldLandmarks?.[11] && worldLandmarks?.[12]) {
            const wl = worldLandmarks[11];
            const wr = worldLandmarks[12];
            const dz = wl.z - wr.z;
            const dx = Math.max(0.12, Math.hypot(wl.x - wr.x, wl.y - wr.y));
            targetRotY = clamp(Math.atan2(-dz, dx) * 0.9, -0.75, 0.75);

            if (worldLandmarks[23] && worldLandmarks[24]) {
              const sZ = (wl.z + wr.z) * 0.5;
              const hZ = (worldLandmarks[23].z + worldLandmarks[24].z) * 0.5;
              targetRotX = clamp((hZ - sZ) * 0.55, -0.35, 0.35);
            }
          }

          // Articulated Left & Right 3D Sleeve Tracking from Elbow Landmarks
          let targetLeftArmZ = 0.32;
          let targetRightArmZ = -0.32;
          const leftElbow = landmarks?.[13];
          const rightElbow = landmarks?.[14];

          if (leftElbow && (leftElbow.visibility ?? 0) > 0.35) {
            const eL = toWorld(leftElbow);
            const dx = eL.x - pL.x;
            const dy = eL.y - pL.y;
            // Straight down is (0, -1); swinging outward to +X gives positive Z rotation
            const armAngle = Math.atan2(dx, -dy) - targetRotZ;
            targetLeftArmZ = clamp(armAngle, -0.35, 1.35);
          }

          if (rightElbow && (rightElbow.visibility ?? 0) > 0.35) {
            const eR = toWorld(rightElbow);
            const dx = eR.x - pR.x;
            const dy = eR.y - pR.y;
            // Straight down is (0, -1); swinging outward to -X gives negative Z rotation
            const armAngle = Math.atan2(dx, -dy) - targetRotZ;
            targetRightArmZ = clamp(armAngle, -1.35, 0.35);
          }

          // Position slightly above shoulder line so collar hugs base of neck cleanly
          const targetY = midY + (0.04 + yOffsetRef.current) * targetScaleY;

          const alpha = smooth.initialized ? 0.3 : 1;
          smooth.initialized = true;
          smooth.x = lerp(smooth.x, midX, alpha);
          smooth.y = lerp(smooth.y, targetY, alpha);
          smooth.scaleX = lerp(smooth.scaleX, targetScaleX, alpha);
          smooth.scaleY = lerp(smooth.scaleY, targetScaleY, alpha);
          smooth.scaleZ = lerp(smooth.scaleZ, targetScaleZ, alpha);
          smooth.rotX = lerpAngle(smooth.rotX, targetRotX, alpha);
          smooth.rotY = lerpAngle(smooth.rotY, targetRotY, alpha);
          smooth.rotZ = lerpAngle(smooth.rotZ, targetRotZ, alpha);
          smooth.leftArmZ = lerpAngle(smooth.leftArmZ, targetLeftArmZ, 0.25);
          smooth.rightArmZ = lerpAngle(smooth.rightArmZ, targetRightArmZ, 0.25);
        } else {
          smooth.lostFrames += 1;
          if (smooth.lostFrames > 14) {
            smooth.visible = false;
            smooth.initialized = false;
            updateArStatus("searching");
          }
        }
      }

      rig.root.visible = smooth.visible;
      if (smooth.visible) {
        rig.root.position.set(smooth.x, smooth.y, 0);
        rig.root.scale.set(smooth.scaleX, smooth.scaleY, smooth.scaleZ);
        rig.root.rotation.set(smooth.rotX, smooth.rotY, smooth.rotZ);
        rig.leftSleevePivot.rotation.set(0.05, 0, smooth.leftArmZ);
        rig.rightSleevePivot.rotation.set(0.05, 0, smooth.rightArmZ);
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
      if (videoNode) {
        videoNode.srcObject = null;
      }
      if (landmarker) {
        landmarker.close();
      }
      rig.dispose();
      renderer.dispose();
    };
  }, [facingMode, isOpen, mode, retryToken, updateArStatus]);

  const switchMode = (next: ViewMode) => {
    setMode(next);
    setErrorMessage(null);
    updateArStatus(next === "ar" ? "loading-camera" : "idle");
  };

  // Pointer drag handlers for 360° 3D Studio inspection
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== "studio") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    orbitRef.current.dragging = true;
    orbitRef.current.lastX = event.clientX;
    orbitRef.current.lastY = event.clientY;
    setAutoRotate(false);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== "studio" || !orbitRef.current.dragging) return;
    const dx = event.clientX - orbitRef.current.lastX;
    const dy = event.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = event.clientX;
    orbitRef.current.lastY = event.clientY;
    orbitRef.current.targetRotY += dx * 0.01;
    orbitRef.current.targetRotX = clamp(orbitRef.current.targetRotX + dy * 0.007, -0.55, 0.55);
  };

  const handlePointerUp = () => {
    orbitRef.current.dragging = false;
  };

  const setStudioAngle = (rotY: number) => {
    setAutoRotate(false);
    orbitRef.current.targetRotY = rotY;
    orbitRef.current.targetRotX = 0.05;
  };

  // Composite HD Snapshot Download (Camera + 3D Wearpack OR Studio 3D Render)
  const handleCaptureSnapshot = () => {
    const stage = stageRef.current;
    const glCanvas = webglCanvasRef.current;
    if (!stage || !glCanvas) return;

    const outW = glCanvas.width;
    const outH = glCanvas.height;
    if (outW === 0 || outH === 0) return;

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext("2d");
    if (!ctx) return;

    if (mode === "studio") {
      ctx.fillStyle = "#DFE8FF";
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(glCanvas, 0, 0, outW, outH);
    } else {
      const video = videoRef.current;
      ctx.fillStyle = "#051329";
      ctx.fillRect(0, 0, outW, outH);

      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        // Compute exact object-cover source rectangle
        const vAspect = video.videoWidth / video.videoHeight;
        const cAspect = outW / outH;
        let sx = 0;
        let sy = 0;
        let sw = video.videoWidth;
        let sh = video.videoHeight;

        if (vAspect > cAspect) {
          sw = video.videoHeight * cAspect;
          sx = (video.videoWidth - sw) / 2;
        } else {
          sh = video.videoWidth / cAspect;
          sy = (video.videoHeight - sh) / 2;
        }

        ctx.save();
        if (isMirrored) {
          ctx.translate(outW, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
        ctx.drawImage(glCanvas, 0, 0, outW, outH);
        ctx.restore();
      } else {
        ctx.drawImage(glCanvas, 0, 0, outW, outH);
      }
    }

    // Crisp SIJA Neo-Brutalist corner badge watermark
    const pad = Math.round(outW * 0.025);
    const badgeW = Math.round(Math.max(190, outW * 0.2));
    const badgeH = Math.round(badgeW * 0.22);
    ctx.fillStyle = "#051329";
    ctx.fillRect(pad + 3, outH - badgeH - pad + 3, badgeW, badgeH);
    ctx.fillStyle = "#FF542E";
    ctx.fillRect(pad, outH - badgeH - pad, badgeW, badgeH);
    ctx.strokeStyle = "#051329";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, outH - badgeH - pad, badgeW, badgeH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 italic ${Math.round(badgeH * 0.46)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WEARPACK SIJA • SMKN 26", pad + badgeW / 2, outH - badgeH / 2 - pad);

    const link = document.createElement("a");
    link.download = `wearpack-sija-tryon-${Date.now()}.png`;
    link.href = outCanvas.toDataURL("image/png");
    link.click();

    setCaptureNotice(true);
    window.setTimeout(() => setCaptureNotice(false), 2200);
  };

  if (!isOpen) return null;

  const statusText: Record<ArStatus, string> = {
    idle: "Mode 3D 360°",
    "loading-camera": "Menghubungkan kamera HD...",
    "loading-ai": "Memuat MediaPipe Pose 3D...",
    searching: "Posisikan bahu & dada di depan kamera",
    tracking: "Pose Terkunci • Wearpack 3D Aktif",
    error: "Kamera / MediaPipe tidak aktif",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wearpack-tryon-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-navy/80 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="brutal-border brutal-shadow-lg flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-surface-white"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink-navy bg-surface-ice px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="brutal-border-thin rounded-full bg-brand-orange px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-surface-white">
              3D AR
            </span>
            <h3
              id="wearpack-tryon-title"
              className="text-base font-black tracking-tight text-ink-navy sm:text-lg"
            >
              Coba Wearpack <span className="text-brand-orange">SIJA</span>
            </h3>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Mode pratinjau wearpack"
              className="brutal-border-thin inline-flex rounded-xl bg-surface-white p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "ar"}
                onClick={() => switchMode("ar")}
                className={`brutal-focus inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  mode === "ar"
                    ? "bg-ink-navy text-surface-white"
                    : "text-ink-navy hover:bg-surface-ice"
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AR Kamera</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "studio"}
                onClick={() => switchMode("studio")}
                className={`brutal-focus inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  mode === "studio"
                    ? "bg-ink-navy text-surface-white"
                    : "text-ink-navy hover:bg-surface-ice"
                }`}
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat 3D 360°</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela coba wearpack"
              className="brutal-border-thin brutal-shadow-xs brutal-interactive brutal-focus flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-surface-white text-ink-navy"
            >
              <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main 3D / AR Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative min-h-[380px] flex-1 overflow-hidden sm:min-h-[480px] ${
            mode === "studio"
              ? "cursor-grab bg-surface-ice active:cursor-grabbing"
              : "bg-ink-navy"
          }`}
        >
          {/* Live HD Webcam Feed (AR Mode) */}
          <video
            ref={videoRef}
            playsInline
            muted
            className={`absolute inset-0 h-full w-full object-cover ${
              mode === "ar" ? "block" : "hidden"
            } ${isMirrored ? "-scale-x-100" : ""}`}
          />

          {/* Subtle Studio Floor Shadow (3D 360° Mode) */}
          {mode === "studio" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-7 flex justify-center"
            >
              <div className="h-7 w-56 rounded-full bg-ink-navy/15" />
            </div>
          )}

          {/* Optional MediaPipe Skeleton Overlay */}
          <canvas
            ref={skeletonCanvasRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              mode === "ar" && showSkeleton ? "block" : "hidden"
            } ${isMirrored ? "-scale-x-100" : ""}`}
          />

          {/* Three.js HD 3D Wearpack WebGL Canvas */}
          <canvas
            ref={webglCanvasRef}
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              mode === "ar" && isMirrored ? "-scale-x-100" : ""
            }`}
          />

          {/* Status Pill Overlay (Top-Left) */}
          <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex flex-wrap items-center gap-2">
            <span className="brutal-border-thin brutal-shadow-xs inline-flex items-center gap-2 rounded-full bg-surface-white px-3.5 py-1.5 text-xs font-extrabold text-ink-navy">
              {mode === "ar" && (arStatus === "loading-camera" || arStatus === "loading-ai") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-orange" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    mode === "studio"
                      ? "bg-cta-blue"
                      : arStatus === "tracking"
                        ? "bg-emerald-500"
                        : arStatus === "error"
                          ? "bg-red-500"
                          : "bg-brand-orange"
                  }`}
                />
              )}
              <span>
                {mode === "studio"
                  ? "Geser untuk memutar Wearpack SIJA 360°"
                  : statusText[arStatus]}
              </span>
            </span>
          </div>

          {/* Snapshot Saved Toast */}
          {captureNotice && (
            <div className="pointer-events-none absolute right-3.5 top-3.5 z-20">
              <span className="brutal-border-thin brutal-shadow-xs inline-flex items-center gap-1.5 rounded-full bg-brand-peach px-3.5 py-1.5 text-xs font-extrabold text-ink-navy">
                <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                Foto HD tersimpan!
              </span>
            </div>
          )}

          {/* Pose Alignment Guide while searching in AR mode */}
          {mode === "ar" && arStatus === "searching" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6"
            >
              <svg
                viewBox="0 0 260 280"
                className="h-[68%] max-h-[320px] w-auto text-surface-white/75"
                fill="none"
              >
                <circle
                  cx="130"
                  cy="68"
                  r="34"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeDasharray="8 8"
                />
                <path
                  d="M42 260 C46 184, 72 132, 130 132 C188 132, 214 184, 218 260"
                  stroke="#FF542E"
                  strokeWidth="3.5"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                />
              </svg>
              <p className="brutal-border-thin mt-3 rounded-full bg-ink-navy/90 px-4 py-1.5 text-xs font-bold text-surface-white">
                Berdiri atau duduk 60–120 cm agar bahu terlihat jelas
              </p>
            </div>
          )}

          {/* Camera / MediaPipe Error Fallback Overlay */}
          {mode === "ar" && arStatus === "error" && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink-navy/90 p-6">
              <div className="brutal-border brutal-shadow-md max-w-md rounded-2xl bg-surface-white p-6 text-center">
                <div className="brutal-border-thin mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-peach text-ink-navy">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-lg font-black tracking-tight text-ink-navy">
                  Kamera AR Belum Aktif
                </h4>
                <p className="mt-2 text-xs leading-relaxed text-text-muted sm:text-sm">
                  {errorMessage}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRetryToken((prev) => prev + 1)}
                    className="brutal-border-thin brutal-shadow-xs brutal-interactive brutal-focus inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface-white px-4 py-2 text-xs font-extrabold text-ink-navy"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Coba Lagi
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("studio")}
                    className="brutal-border-thin brutal-shadow-xs brutal-interactive brutal-focus inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2 text-xs font-extrabold text-surface-white"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Buka Mode 3D 360°
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Interactive Controls Dock */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink-navy bg-surface-white px-4 py-3 sm:px-6">
          {mode === "ar" ? (
            <>
              {/* Fit & Size Controls */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-1">
                  <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-text-muted">
                    Ukuran
                  </span>
                  {(["S", "M", "L", "XL"] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSizeKey(key)}
                      className={`brutal-border-thin brutal-focus h-8 w-8 cursor-pointer rounded-lg font-mono text-xs font-bold transition-colors ${
                        sizeKey === key
                          ? "bg-brand-orange text-surface-white"
                          : "bg-surface-white text-ink-navy hover:bg-surface-ice"
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>

                {/* Vertical Collar Nudge */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setYOffset((v) => clamp(Number((v + 0.04).toFixed(2)), -0.2, 0.24))}
                    aria-label="Geser wearpack ke atas"
                    title="Geser ke atas"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <MoveUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setYOffset((v) => clamp(Number((v - 0.04).toFixed(2)), -0.2, 0.24))}
                    aria-label="Geser wearpack ke bawah"
                    title="Geser ke bawah"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <MoveDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* MediaPipe Skeleton & Camera Utilities */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSkeleton((v) => !v)}
                    aria-pressed={showSkeleton}
                    title="Tampilkan titik pose MediaPipe"
                    className={`brutal-border-thin brutal-focus inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      showSkeleton
                        ? "bg-brand-peach text-ink-navy"
                        : "bg-surface-white text-ink-navy hover:bg-surface-ice"
                    }`}
                  >
                    <Scan className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Pose</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMirrored((v) => !v)}
                    aria-pressed={isMirrored}
                    title="Cerminkan kamera"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === "user" ? "environment" : "user"))
                    }
                    title="Ganti kamera depan/belakang"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* HD Snapshot Capture CTA */}
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                className="brutal-border-thin brutal-shadow-sm brutal-interactive brutal-focus inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cta-blue px-4 py-2 text-xs font-extrabold text-surface-white sm:text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Ambil Foto HD</span>
              </button>
            </>
          ) : (
            <>
              {/* 360° Studio Inspection Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  {[
                    { label: "Depan", angle: 0 },
                    { label: "Samping", angle: -Math.PI / 2 },
                    { label: "Belakang", angle: Math.PI },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setStudioAngle(preset.angle)}
                      className="brutal-border-thin brutal-focus cursor-pointer rounded-lg bg-surface-white px-3 py-1.5 text-xs font-bold text-ink-navy hover:bg-surface-ice"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-pressed={autoRotate}
                  className={`brutal-border-thin brutal-focus inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                    autoRotate
                      ? "bg-brand-peach text-ink-navy"
                      : "bg-surface-white text-ink-navy hover:bg-surface-ice"
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Auto Putar</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStudioZoom((z) => clamp(Number((z - 0.12).toFixed(2)), 0.72, 1.45))}
                    aria-label="Perkecil 3D"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioZoom((z) => clamp(Number((z + 0.12).toFixed(2)), 0.72, 1.45))}
                    aria-label="Perbesar 3D"
                    className="brutal-border-thin brutal-focus flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-surface-white text-ink-navy hover:bg-surface-ice"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCaptureSnapshot}
                className="brutal-border-thin brutal-shadow-sm brutal-interactive brutal-focus inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cta-blue px-4 py-2 text-xs font-extrabold text-surface-white sm:text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Simpan Render 3D</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
