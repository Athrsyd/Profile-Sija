import { useCallback, useEffect, useRef, useState } from 'react';
import { VtoScene } from './components/VtoScene';
import { usePoseTracker } from './pose/usePoseTracker';
import type { ClothSimParams, VtoPerfMetrics } from './types/vto';
import { WearpackWasmBridge } from './wasm/wearpackWasm';

const INITIAL_PARAMS: ClothSimParams = {
  windStrength: 0.25,
  clothStiffness: 0.72,
  poseSmoothing: 0.42,
  wireframe: false,
  cameraActive: false,
  mirrorCamera: true,
  demoMotion: 'idle',
  atlasResolution: 2048,
};

export function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const orbitYawRef = useRef<number>(0);
  const orbitPitchRef = useRef<number>(0.04);
  const orbitZoomRef = useRef<number>(1.35);

  const [wasm, setWasm] = useState<WearpackWasmBridge | null>(null);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [params, setParams] = useState<ClothSimParams>(INITIAL_PARAMS);
  const [showJoints, setShowJoints] = useState<boolean>(false);
  const [sceneMounted, setSceneMounted] = useState<boolean>(true);
  const [metrics, setMetrics] = useState<VtoPerfMetrics>({
    fps: 0,
    wasmStepMs: 0,
    vertexCount: 0,
    triangleCount: 0,
    wasmBytes: 0,
  });

  const { poseRef, poseStatus, poseError } = usePoseTracker(videoRef, params);

  useEffect(() => {
    let active = true;
    let instance: WearpackWasmBridge | null = null;

    WearpackWasmBridge.load('/wasm/wearpack_core.wasm')
      .then((bridge) => {
        if (!active) {
          bridge.dispose();
          return;
        }
        instance = bridge;
        setWasm(bridge);
        setMetrics((prev) => ({
          ...prev,
          vertexCount: bridge.vertexCount,
          triangleCount: Math.round(bridge.indexCount / 3),
          wasmBytes: bridge.wasmBytes,
        }));
      })
      .catch((err) => {
        if (!active) return;
        setWasmError(err instanceof Error ? err.message : 'Gagal memuat wearpack_core.wasm');
      });

    return () => {
      active = false;
      instance?.dispose();
    };
  }, []);

  const handleMetrics = useCallback((next: VtoPerfMetrics) => {
    setMetrics(next);
  }, []);

  const setViewAngle = (yaw: number, pitch = 0.04) => {
    orbitYawRef.current = yaw;
    orbitPitchRef.current = pitch;
  };

  return (
    <div className="vto-shell">
      <div className="vto-stage">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`vto-video ${params.mirrorCamera ? 'mirrored' : ''} ${
            params.cameraActive ? '' : 'hidden'
          }`}
        />

        {wasm && sceneMounted && (
          <VtoScene
            wasm={wasm}
            poseRef={poseRef}
            params={params}
            showJoints={showJoints}
            orbitYawRef={orbitYawRef}
            orbitPitchRef={orbitPitchRef}
            orbitZoomRef={orbitZoomRef}
            onMetrics={handleMetrics}
          />
        )}

        {/* Top Telemetry HUD */}
        <div className="vto-hud-top">
          <div className="hud-card">
            <div className="brand-title">
              <span className="brand-dot" />
              <span>SMKN 26 Wearpack VTO</span>
            </div>
            <div className="brand-sub">{poseStatus}</div>
          </div>

          <div className="hud-card metrics-grid">
            <span className="metrics-label">FPS</span>
            <span className="metrics-val">{metrics.fps}</span>
            <span className="metrics-label">WASM Step</span>
            <span className="metrics-val">{metrics.wasmStepMs.toFixed(2)} ms</span>
            <span className="metrics-label">Mesh</span>
            <span className="metrics-val">
              {metrics.vertexCount}v / {metrics.triangleCount}t
            </span>
            <span className="metrics-label">WASM Size</span>
            <span className="metrics-val">{(metrics.wasmBytes / 1024).toFixed(1)} KB</span>
          </div>
        </div>

        {/* Bottom Control Dock */}
        <div className="vto-controls">
          {(wasmError || poseError) && (
            <div className="error-banner">{wasmError ?? poseError}</div>
          )}

          <div className="btn-row">
            <button
              type="button"
              className={`vto-btn ${params.cameraActive ? 'primary' : ''}`}
              onClick={() => setParams((p) => ({ ...p, cameraActive: !p.cameraActive }))}
            >
              {params.cameraActive ? 'Matikan Kamera' : 'Aktifkan Kamera VTO'}
            </button>

            {params.cameraActive && (
              <button
                type="button"
                className={`vto-btn ${params.mirrorCamera ? 'active' : ''}`}
                onClick={() => setParams((p) => ({ ...p, mirrorCamera: !p.mirrorCamera }))}
              >
                Mirror: {params.mirrorCamera ? 'ON' : 'OFF'}
              </button>
            )}

            <button
              type="button"
              className={`vto-btn ${showJoints ? 'active' : ''}`}
              onClick={() => setShowJoints((v) => !v)}
            >
              Sendi Rig
            </button>

            <button
              type="button"
              className={`vto-btn ${params.wireframe ? 'active' : ''}`}
              onClick={() => setParams((p) => ({ ...p, wireframe: !p.wireframe }))}
            >
              Wireframe
            </button>

            <button
              type="button"
              className={`vto-btn ${!sceneMounted ? 'active' : ''}`}
              onClick={() => setSceneMounted((v) => !v)}
              title="Uji auto-dispose & remount WebGL geometry/material"
            >
              {sceneMounted ? 'Dispose 3D' : 'Mount 3D'}
            </button>
          </div>

          {!params.cameraActive && (
            <div className="btn-row">
              <span className="status-pill">Gerak Demo:</span>
              {(['idle', 'wave', 'twist', 'reach'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`vto-btn ${params.demoMotion === mode ? 'active' : ''}`}
                  onClick={() => setParams((p) => ({ ...p, demoMotion: mode }))}
                >
                  {mode.toUpperCase()}
                </button>
              ))}
              <button type="button" className="vto-btn" onClick={() => setViewAngle(0)}>
                Depan
              </button>
              <button type="button" className="vto-btn" onClick={() => setViewAngle(Math.PI)}>
                Belakang
              </button>
              <button type="button" className="vto-btn" onClick={() => setViewAngle(0.7)}>
                45°
              </button>
            </div>
          )}

          <div className="sliders-row">
            <label className="slider-item">
              <div className="slider-header">
                <span>Kelenturan Kain</span>
                <span>{Math.round((1.5 - params.clothStiffness) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.25}
                step={0.05}
                value={params.clothStiffness}
                onChange={(e) =>
                  setParams((p) => ({ ...p, clothStiffness: Number(e.target.value) }))
                }
              />
            </label>

            <label className="slider-item">
              <div className="slider-header">
                <span>Angin / Flutter</span>
                <span>{params.windStrength.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={params.windStrength}
                onChange={(e) =>
                  setParams((p) => ({ ...p, windStrength: Number(e.target.value) }))
                }
              />
            </label>

            <label className="slider-item">
              <div className="slider-header">
                <span>Pose Smoothing</span>
                <span>{params.poseSmoothing.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.12}
                max={0.95}
                step={0.04}
                value={params.poseSmoothing}
                onChange={(e) =>
                  setParams((p) => ({ ...p, poseSmoothing: Number(e.target.value) }))
                }
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
