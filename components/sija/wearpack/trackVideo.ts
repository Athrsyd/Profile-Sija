import type { BodyMask, createVision, Landmark, Observation, Task } from "./vision";

interface Crop {
  x: number;
  width: number;
  height: number;
}

// One frame in flight per model. Use a smaller copy for the 256px segmenter.
function createTracker(
  task: Task,
  video: HTMLVideoElement,
  signal: AbortSignal,
  onReady: (usesCpu: boolean) => void,
  onResult: (sample: Observation, aspect: number) => void,
  onFailure: () => void,
  cpuOnly: boolean,
) {
  let active: Worker | undefined;
  let ready = false;
  let busy = false;
  let deadline: number | undefined;
  let slow = 0;
  const maxEdge = task === "mask" ? 320 : (navigator.hardwareConcurrency || 4) <= 4 ? 448 : 576;

  function stop() {
    ready = busy = false;
    clearTimeout(deadline);
    active?.terminate();
    active = undefined;
  }

  function recover() {
    stop();
    if (signal.aborted) return;
    if (!cpuOnly) {
      cpuOnly = true;
      start();
    } else {
      onFailure();
    }
  }

  function start() {
    try {
      const worker = new Worker(new URL("./vision.worker.ts", import.meta.url));
      active = worker;
      worker.onerror = () => { if (active === worker) recover(); };
      worker.onmessage = ({ data }) => {
        if (worker !== active || signal.aborted) return;
        clearTimeout(deadline);
        if (data !== "ready") return recover();
        ready = true;
        onReady(cpuOnly);
      };
      deadline = window.setTimeout(recover, 90000);
      worker.postMessage({ task, cpuOnly });
    } catch {
      stop();
      onFailure();
    }
  }
  signal.addEventListener("abort", stop, { once: true });
  start();

  return (time: number, crop: Crop) => {
    const worker = active;
    if (!worker || !ready || busy || signal.aborted) return false;
    busy = true;
    const source = video.srcObject;
    const ratio = Math.min(1, maxEdge / Math.max(crop.width, crop.height));
    const current = () => source === video.srcObject && video.videoHeight === crop.height;
    worker.onmessage = ({ data }: MessageEvent<Observation | "failed">) => {
      if (worker !== active || signal.aborted) return;
      clearTimeout(deadline);
      busy = false;
      if (data === "failed") return recover();
      if (!current()) return;
      onResult(data, crop.width / crop.height);
      // Some mobile GPU drivers compile successfully but stall on readback.
      slow = performance.now() - time > 450 ? slow + 1 : 0;
      if (!cpuOnly && slow >= 4) recover();
    };
    deadline = window.setTimeout(recover, 6000);
    createImageBitmap(video, crop.x, 0, crop.width, crop.height, {
      resizeWidth: Math.max(1, Math.round(crop.width * ratio)),
      resizeHeight: Math.max(1, Math.round(crop.height * ratio)),
      resizeQuality: "low",
    }).then(frame => {
      if (active !== worker) return frame.close();
      if (!current()) {
        busy = false;
        clearTimeout(deadline);
        return frame.close();
      }
      try {
        worker.postMessage({ frame, time }, [frame]);
      } catch {
        frame.close();
        recover();
      }
    }).catch(() => {
      if (active !== worker) return;
      if (current() && video.readyState >= 2) recover();
      else {
        busy = false;
        clearTimeout(deadline);
      }
    });
    return true;
  };
}

type MaskFrame = {
  time: number;
  aspect: number;
  landmarks?: Landmark[];
  mask?: BodyMask;
};

export function trackVideo(
  video: HTMLVideoElement,
  signal: AbortSignal,
  onReady: () => void,
  onPose: (pose: Observation, frameAspect: number) => void,
  onError: () => void,
  preferCpu: boolean,
) {
  let poses: ReturnType<typeof createTracker> | undefined;
  let masks: ReturnType<typeof createTracker> | undefined;
  let fallback: Awaited<ReturnType<typeof createVision>> | undefined;
  let source: HTMLVideoElement["srcObject"];
  let paired: MaskFrame | undefined;
  let lastVideoTime = -1;
  let nextTime = 0;
  let nextMask = 0;
  let handsForward = false;
  let maskStarted = false;

  function receiveMask(sample: Observation) {
    if (!paired || sample.time !== paired.time) return;
    const cost = performance.now() - sample.time;
    nextMask = sample.time + Math.max(handsForward ? 55 : 115, cost * 1.7);
    if (sample.mask) paired.mask = sample.mask;
    else paired = undefined;
  }

  function receivePose(sample: Observation, aspect: number) {
    const p = sample.landmarks;
    if (p) {
      const chest = (p[11].z + p[12].z) * 0.5;
      handsForward = [15, 16].some(id => p[id].visibility > 0.32 && p[id].z < chest - 0.06);
      // Start the second worker only after pose is usable and runtime bytes cached.
      if (!maskStarted && !fallback) {
        maskStarted = true;
        masks = createTracker("mask", video, signal, () => {}, receiveMask, () => {
          paired = undefined;
          masks = undefined;
        }, preferCpu);
      }
    }
    if (paired?.time === sample.time) paired.landmarks = p;
    if (paired?.mask) {
      // Slow masks can still describe a stationary person. The shader blends
      // each arm back to live pose as it moves away from the paired landmarks.
      if (paired.landmarks && paired.aspect === aspect && performance.now() - paired.time < 2400) {
        sample.mask = paired.mask;
        sample.mask.landmarks = paired.landmarks;
      }
      paired = undefined;
    }
    onPose(sample, aspect);
  }

  async function startFallback() {
    if (signal.aborted) return;
    try {
      const { createVision } = await import("./vision");
      if (signal.aborted) return;
      fallback = await createVision("pose", signal, true);
      if (!signal.aborted) onReady();
    } catch {
      if (!signal.aborted) onError();
    }
  }

  if (typeof createImageBitmap === "function" && typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined") {
    poses = createTracker("pose", video, signal, usesCpu => {
      // Don't repeat a stalled GPU startup when creating the segmenter.
      preferCpu = usesCpu;
      onReady();
    }, receivePose, startFallback, preferCpu);
  } else {
    void startFallback();
  }

  return (now: number, stageAspect: number) => {
    if (now < nextTime || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    if (source !== video.srcObject) {
      source = video.srcObject;
      lastVideoTime = -1;
      paired = undefined;
      nextMask = 0;
    }
    if (video.currentTime === lastVideoTime) return;
    if (fallback) {
      nextTime = now + 1000 / 15;
      lastVideoTime = video.currentTime;
      try {
        receivePose(fallback(video, now), video.videoWidth / video.videoHeight);
      } catch {
        onError();
      }
      return;
    }
    // Keep context around a portrait preview without spending most of the
    // available resolution on the hidden sides of a landscape camera.
    const height = video.videoHeight;
    const width = Math.min(video.videoWidth, Math.ceil(height * stageAspect * 1.25));
    const crop = { x: Math.floor((video.videoWidth - width) / 2), width, height };
    if (!poses?.(now, crop)) return;
    nextTime = now + 31;
    lastVideoTime = video.currentTime;
    if (!paired?.mask && now >= nextMask && masks?.(now, crop)) {
      paired = { time: now, aspect: width / height };
    }
  };
}
