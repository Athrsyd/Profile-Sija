import { ImageSegmenter, PoseLandmarker } from "@mediapipe/tasks-vision";
import { assetBytes } from "./assetCache";

const VISION = "@mediapipe/tasks-vision@1.3.0/wasm/vision_wasm_internal";
const MODELS = "https://storage.googleapis.com/mediapipe-models/";
const POSE = {
  url: MODELS + "pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  hash: "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
};
const SEGMENTATION = {
  url: MODELS + "image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite",
  hash: "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
};

export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface BodyMask {
  captured: number;
  width: number;
  height: number;
  pixels: Uint8Array<ArrayBuffer>;
  // Landmarks paired to the segmentation frame, even if pose has moved on.
  landmarks?: Landmark[];
}

export interface Observation {
  time: number;
  landmarks?: Landmark[];
  world?: Landmark[];
  mask?: BodyMask;
}

type Runtime = Parameters<typeof PoseLandmarker.createFromOptions>[0];

function runtimeAsset(ext: string, hash: string) {
  return {
    url: `https://cdn.jsdelivr.net/npm/${VISION}.${ext}`,
    fallback: `https://unpkg.com/${VISION}.${ext}`,
    hash,
  };
}

const loader = runtimeAsset("js", "63ccda62678e13d5070d638e067406717c299a6e72936979d7c6efc4ae9c272d");
const binary = runtimeAsset("wasm", "c17c385bfc0000852dacf350f92c19a0e4bc353c2e17d96a866259bc9f68fe8e");

export type Task = "pose" | "mask";
type Detector = (frame: HTMLVideoElement | ImageBitmap, time: number) => Observation;

async function initialize(
  kind: Task, runtime: Runtime, bytes: ArrayBuffer, delegate: "GPU" | "CPU", signal: AbortSignal,
): Promise<Detector> {
  const baseOptions = { modelAssetBuffer: new Uint8Array(bytes), delegate };
  if (kind === "pose") {
    const pose = await PoseLandmarker.createFromOptions(runtime, {
      baseOptions, runningMode: "VIDEO", numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45,
    });
    if (signal.aborted) pose.close();
    signal.throwIfAborted();
    signal.addEventListener("abort", () => pose.close(), { once: true });
    return (frame, time) => {
      const sample: Observation = { time };
      pose.detectForVideo(frame, time, result => {
        sample.landmarks = result.landmarks[0];
        sample.world = result.worldLandmarks[0];
      });
      return sample;
    };
  }

  const segmenter = await ImageSegmenter.createFromOptions(runtime, {
    baseOptions, runningMode: "VIDEO", outputCategoryMask: true, outputConfidenceMasks: false,
  });
  if (signal.aborted) segmenter.close();
  signal.throwIfAborted();
  signal.addEventListener("abort", () => segmenter.close(), { once: true });
  return (frame, time) => {
    const sample: Observation = { time };
    segmenter.segmentForVideo(frame, time, result => {
      const mask = result.categoryMask;
      if (!mask) return;
      const categories = mask.getAsUint8Array();
      // Expand labels to two channels for linear interpolation at the edges.
      const pixels = new Uint8Array(categories.length * 2);
      for (let i = 0; i < categories.length; ++i) {
        const id = categories[i];
        if (id === 1 || id === 3) pixels[2 * i] = 255; // hair, face
        if (id === 2) pixels[2 * i + 1] = 255; // skin
      }
      sample.mask = { captured: time, width: mask.width, height: mask.height, pixels };
    });
    return sample;
  };
}

export async function createVision(kind: Task, signal: AbortSignal, cpuOnly = false): Promise<Detector> {
  const [js, wasm, task] = await Promise.all([
    assetBytes(loader, signal), assetBytes(binary, signal),
    assetBytes(kind === "pose" ? POSE : SEGMENTATION, signal),
  ]);
  signal.throwIfAborted();
  const runtime: Runtime = {
    wasmLoaderPath: URL.createObjectURL(new Blob([js], { type: "text/javascript" })),
    wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: "application/wasm" })),
  };
  const load = async (files: Runtime) => {
    if (!cpuOnly) {
      try {
        return await initialize(kind, files, task, "GPU", signal);
      } catch {
        signal.throwIfAborted();
      }
    }
    return initialize(kind, files, task, "CPU", signal);
  };
  try {
    return await load(runtime);
  } catch (error) {
    signal.throwIfAborted();
    // Only script-loading failures warrant retrying with a non-blob URL.
    if (!(error instanceof Event || error instanceof DOMException || error instanceof TypeError)) throw error;
    return load({ wasmLoaderPath: loader.url, wasmBinaryPath: binary.url });
  } finally {
    URL.revokeObjectURL(runtime.wasmLoaderPath);
    URL.revokeObjectURL(runtime.wasmBinaryPath);
  }
}
