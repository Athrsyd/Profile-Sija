"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import {
  ArrowLeft,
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
} from "lucide-react";
import { loadWearpack, studioLights } from "./wearpackModel";
import { trackVideo } from "./trackVideo";
import type { Landmark } from "./vision";

type ViewMode = "ar" | "studio";
type ArStatus = "idle" | "loading-camera" | "loading-ai" | "searching" | "tracking" | "error";
type SizeKey = "S" | "M" | "L" | "XL";

const SIZE_SCALES: Record<SizeKey, number> = {
  S: 0.94,
  M: 1,
  L: 1.07,
  XL: 1.14,
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function drawSkeleton(canvas: HTMLCanvasElement, points: Landmark[], aspect: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !Number.isFinite(aspect)) return;
  const { width: w, height: h } = canvas;
  const width = Math.max(w, h * aspect), height = width / aspect;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = "#42f5d4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) {
    if (points[a].visibility < 0.4 || points[b].visibility < 0.4) continue;
    ctx.moveTo(w / 2 + (points[a].x - 0.5) * width, h / 2 + (points[a].y - 0.5) * height);
    ctx.lineTo(w / 2 + (points[b].x - 0.5) * width, h / 2 + (points[b].y - 0.5) * height);
  }
  ctx.stroke();
}

export default function WearpackTryOnView() {
  const [mode, setMode] = useState<ViewMode>("ar");
  const [arStatus, setArStatus] = useState<ArStatus>("loading-camera");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sizeKey, setSizeKey] = useState<SizeKey>("M");
  const [yOffset, setYOffset] = useState<number>(0);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const facingMode = useRef<"user" | "environment">("user");
  const switchCamera = useRef<(() => void) | null>(null);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [studioZoom, setStudioZoom] = useState<number>(1);
  const [captureNotice, setCaptureNotice] = useState<boolean>(false);
  const [retryToken, setRetryToken] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const initialView = useRef(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Changing fit controls does not restart the camera.
  const mirrorRef = useRef(isMirrored);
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

  useEffect(() => {
    mirrorRef.current = isMirrored;
  }, [isMirrored]);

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

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = webglCanvasRef.current;
    const video = videoRef.current;
    const overlay = skeletonCanvasRef.current;
    if (!stage || !canvas || !video || !overlay) return;
    const ar = mode === "ar";
    const controller = new AbortController();
    const { signal } = controller;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 20);
    camera.position.z = 5;
    const light = studioLights(scene, ar);
    let renderer: THREE.WebGLRenderer | undefined;
    let model: Awaited<ReturnType<typeof loadWearpack>> | undefined;
    let stream: MediaStream | undefined;
    let sample: ReturnType<typeof trackVideo> | undefined;
    let switching = false;
    let frameAspect = 1;
    let latest: Landmark[] | undefined;
    let aspect = 1;
    let raf = 0;
    let previous = 0;
    let lastZoom = 0;
    let wasVisible = false;
    let softwareGL = false;
    let ready = false;
    const orbit = orbitRef.current;

    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h || !renderer) return;
      aspect = w / h;
      lastZoom = 0;
      camera.left = -aspect / 2;
      camera.right = aspect / 2;
      camera.updateProjectionMatrix();
      const pixels = ar ? 800000 : 1900000;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixels / (w * h)));
      renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
      overlay.width = canvas.width;
      overlay.height = canvas.height;
    };
    const observer = new ResizeObserver(resize);

    const dispose = () => {
      if (signal.aborted) return;
      controller.abort();
      switchCamera.current = null;
      cancelAnimationFrame(raf);
      observer.disconnect();
      stream?.getTracks().forEach((track) => track.stop());
      if (video.srcObject === stream) video.srcObject = null;
      model?.dispose();
      // Discard custom mask blending before reusing the canvas in another mode.
      renderer?.resetState();
      renderer?.clear();
      renderer?.dispose();
      overlay.getContext("2d")?.clearRect(0, 0, overlay.width, overlay.height);
    };

    const fail = (message: string) => {
      if (signal.aborted) return;
      dispose();
      setErrorMessage(message);
      updateArStatus("error");
    };

    const render = (now: number) => {
      if (signal.aborted || !renderer || !model) return;
      raf = requestAnimationFrame(render);
      if (document.hidden) return;
      // Match the camera's 30 Hz budget and leave GPU time for tracking.
      if (now - previous < (ar ? 31 : 15)) return;
      const dt = Math.min((now - previous) / 1000, 0.06);
      previous = now;
      if (ar) {
        if (switching || !stream) return;
        sample?.(now, aspect);
        if (!ready || signal.aborted) return;
        const visible = model.fit(
          now, dt, sizeScaleRef.current, yOffsetRef.current, mirrorRef.current,
        );
        updateArStatus(visible ? "tracking" : "searching");
        if (!visible) {
          if (wasVisible) {
            renderer.clear();
            overlay.getContext("2d")?.clearRect(0, 0, overlay.width, overlay.height);
          }
          wasVisible = false;
          return;
        }
        wasVisible = true;
        if (showSkeletonRef.current && latest) {
          drawSkeleton(overlay, latest, frameAspect);
        }
        light(video, now);
      } else {
        if (!autoRotateRef.current && lastZoom === studioZoomRef.current &&
            Math.abs(orbit.targetRotY - orbit.rotY) < 0.0001 &&
            Math.abs(orbit.targetRotX - orbit.rotX) < 0.0001) return;
        lastZoom = studioZoomRef.current;
        if (autoRotateRef.current && !orbit.dragging) orbit.targetRotY += dt * 0.42;
        const t = 1 - Math.exp(-dt * 12);
        orbit.rotY += (orbit.targetRotY - orbit.rotY) * t;
        orbit.rotX += (orbit.targetRotX - orbit.rotX) * t;
        model.root.rotation.set(orbit.rotX, orbit.rotY, 0, "XYZ");
        const scale = Math.min(1.11, aspect * 1.01) * lastZoom;
        model.root.scale.setScalar(scale);
        stage.style.setProperty("--hem", `${50 - 36 * scale}%`);
      }
      renderer.render(scene, camera);
    };

    const openCamera = async (swap = false) => {
      if (switching || signal.aborted) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("Kamera butuh HTTPS atau localhost. Kamu juga bisa melihat model di mode 360°.");
        return;
      }
      switching = true;
      updateArStatus("loading-camera");
      if (swap) {
        // Phones often require releasing one lens before opening the other.
        // Keep the WebGL context, MediaPipe worker and Wasm allocations alive.
        facingMode.current = facingMode.current === "user" ? "environment" : "user";
        const old = stream;
        stream = undefined;
        video.srcObject = null;
        old?.getTracks().forEach(track => track.stop());
        model?.resetTracking?.();
        renderer?.clear();
        overlay.getContext("2d")?.clearRect(0, 0, overlay.width, overlay.height);
        latest = undefined;
        wasVisible = false;
      }
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode.current },
            width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
          },
          audio: false,
        });
        if (signal.aborted) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = next;
        video.srcObject = next;
        await video.play();
        if (signal.aborted) return;
        updateArStatus(ready ? "searching" : "loading-ai");
        sample ??= trackVideo(video, signal, () => { ready = true; }, (pose, ratio) => {
          frameAspect = ratio;
          latest = pose.landmarks;
          model?.observe?.(pose, aspect, frameAspect, performance.now());
        }, () => fail("Pelacakan tubuh gagal dimuat. Periksa koneksi atau buka mode 360°."), softwareGL);
        next.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (stream === next) fail("Koneksi kamera terputus. Coba nyalakan lagi.");
        }, { signal });
      } catch (error) {
        fail(error instanceof DOMException && error.name === "NotAllowedError"
          ? "Izinkan akses kamera di pengaturan browser, lalu coba lagi."
          : "Kamera tidak bisa dibuka. Tutup aplikasi kamera lain lalu coba lagi.");
      } finally {
        switching = false;
      }
    };

    const start = async () => {
      if (signal.aborted) return;
      // A link to the studio must never open a camera permission prompt.
      if (initialView.current) {
        initialView.current = false;
        if (window.location.hash === "#studio") {
          setMode("studio");
          return;
        }
      }
      updateArStatus(ar ? "loading-camera" : "idle");
      try {
        renderer = new THREE.WebGLRenderer({
          canvas, alpha: true, antialias: true, preserveDrawingBuffer: true,
        });
        renderer.setClearColor(0x000000, 0);
        if (ar) {
          // Software WebGL can take seconds to compile each inference graph.
          const gl = renderer.getContext();
          const info = gl.getExtension("WEBGL_debug_renderer_info");
          softwareGL = !!info && /swiftshader|llvmpipe|basic render driver/i.test(
            gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
          );
        }
        canvas.addEventListener("webglcontextrestored", resize, { signal });
        resize();
        observer.observe(stage);
      } catch {
        fail("WebGL 2 tidak tersedia. Gunakan browser dengan akselerasi grafis aktif.");
        return;
      }
      if (ar) {
        switchCamera.current = () => void openCamera(true);
        void openCamera();
      }
      if (signal.aborted) return;
      try {
        model = await loadWearpack(ar, signal);
        if (signal.aborted) {
          model.dispose();
          return;
        }
        scene.add(model.root);
        raf = requestAnimationFrame(render);
      } catch {
        fail("Model 3D gagal dimuat. Periksa koneksi lalu coba lagi.");
      }
    };
    // A cancelled Strict Mode mount must not request a second camera stream.
    queueMicrotask(start);
    return dispose;
  }, [mode, retryToken, updateArStatus]);

  const switchMode = (next: ViewMode) => {
    if (mode === next) return;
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
    const current = orbitRef.current.rotY;
    const delta = rotY - current;
    orbitRef.current.targetRotY = current + Math.atan2(Math.sin(delta), Math.cos(delta));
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

  const statusText: Record<ArStatus, string> = {
    idle: "Mode 3D 360°",
    "loading-camera": "Menghubungkan kamera HD...",
    "loading-ai": "Memuat MediaPipe Pose 3D...",
    searching: "Posisikan bahu & dada di depan kamera",
    tracking: "Pose Terkunci • Wearpack 3D Aktif",
    error: "Kamera / MediaPipe tidak aktif",
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-5 sm:px-6 sm:py-8">
      <div className="brutal-border brutal-shadow-lg flex min-h-[78dvh] w-full flex-1 flex-col overflow-hidden rounded-3xl bg-surface-white">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink-navy bg-surface-ice px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/program/jurusan/sija#identitas"
              aria-label="Kembali ke halaman Profil SIJA"
              className="brutal-border-thin brutal-shadow-xs brutal-interactive brutal-focus inline-flex items-center gap-1.5 rounded-xl bg-surface-white px-3 py-1.5 text-xs font-extrabold text-ink-navy"
            >
              <ArrowLeft className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>Kembali</span>
            </Link>

            <div className="flex items-center gap-2">
              <span className="brutal-border-thin rounded-full bg-brand-orange px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-surface-white">
                3D AR
              </span>
              <h1 className="text-base font-black tracking-tight text-ink-navy sm:text-lg">
                Coba Wearpack <span className="text-brand-orange">SIJA</span>
              </h1>
            </div>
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
              ? "touch-none cursor-grab bg-surface-ice active:cursor-grabbing"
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
              className="pointer-events-none absolute inset-x-0 flex justify-center"
              style={{ bottom: "var(--hem, 8%)", transform: "translateY(85%)" }}
            >
              <div className="h-6 w-56 rounded-[50%] bg-ink-navy/20 blur-md" />
            </div>
          )}

          {/* Optional MediaPipe Skeleton Overlay */}
          <canvas
            ref={skeletonCanvasRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[1] h-full w-full ${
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
          {arStatus === "error" && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink-navy/90 p-6">
              <div className="brutal-border brutal-shadow-md max-w-md rounded-2xl bg-surface-white p-6 text-center">
                <div className="brutal-border-thin mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-peach text-ink-navy">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-lg font-black tracking-tight text-ink-navy">
                  {mode === "ar" ? "Kamera AR Belum Aktif" : "Model 3D Belum Aktif"}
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
                    hidden={mode === "studio"}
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
                    onClick={() => switchCamera.current?.()}
                    disabled={arStatus === "loading-camera"}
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
    </main>
  );
}
