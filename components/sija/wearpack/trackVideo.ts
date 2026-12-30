import type { createVision, Observation } from "./vision";

// Camera frames are sampled independently of rendering. At most one frame can
// be in flight, even if a low-end phone takes several refreshes per detection.
export function trackVideo(
  video: HTMLVideoElement,
  signal: AbortSignal,
  onReady: () => void,
  onPose: (pose: Observation) => void,
  onError: () => void,
) {
  let worker: Worker | undefined;
  let fallback: Awaited<ReturnType<typeof createVision>> | undefined;
  let usingFallback = false;
  let busy = false;
  let ready = false;
  let lastVideoTime = -1;
  let nextTime = 0;
  let deadline: number | undefined;
  const edge = (navigator.hardwareConcurrency || 4) <= 4 ? 384 : 512;

  const finish = (pose: Observation) => {
    busy = false;
    if (!signal.aborted) onPose(pose);
  };

  const start = () => {
    clearTimeout(deadline);
    ready = true;
    busy = false;
    onReady();
  };

  async function startFallback() {
    if (usingFallback || signal.aborted) return;
    usingFallback = true;
    ready = false;
    clearTimeout(deadline);
    worker?.terminate();
    worker = undefined;
    try {
      const { createVision } = await import("./vision");
      if (signal.aborted) return;
      fallback = await createVision(signal, false);
      if (!signal.aborted) start();
    } catch {
      if (!signal.aborted) onError();
    }
  }

  signal.addEventListener("abort", () => {
    clearTimeout(deadline);
    worker?.terminate();
    worker = undefined;
  }, { once: true });

  try {
    if (!window.createImageBitmap || !window.OffscreenCanvas) throw new Error();
    const active = new Worker(new URL("./vision.worker.ts", import.meta.url));
    worker = active;
    deadline = window.setTimeout(startFallback, 35000);
    active.onerror = () => void startFallback();
    active.onmessage = ({ data }: MessageEvent<Observation | "ready" | "failed">) => {
      if (signal.aborted || active !== worker) return;
      if (data === "failed") void startFallback();
      else if (data === "ready") start();
      else finish(data);
    };
  } catch {
    void startFallback();
  }

  return (now: number) => {
    if (!ready || busy || now < nextTime || video.readyState < 2 ||
        video.currentTime === lastVideoTime || !video.videoWidth) return;
    busy = true;
    lastVideoTime = video.currentTime;
    nextTime = now + (worker ? 1000 / 30 : 1000 / 15);
    const active = worker;
    if (active) {
      const ratio = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
      createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * ratio),
        resizeHeight: Math.round(video.videoHeight * ratio),
        resizeQuality: "low",
      }).then((frame) => {
        if (signal.aborted || worker !== active) return frame.close();
        try {
          active.postMessage({ frame, time: now }, [frame]);
        } catch {
          frame.close();
          void startFallback();
        }
      }).catch(startFallback);
    } else if (fallback) {
      try {
        finish(fallback(video, now));
      } catch {
        onError();
      }
    }
  };
}
