import { FilesetResolver, ImageSegmenter, PoseLandmarker } from "@mediapipe/tasks-vision";

const VISION_ROOTS = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm",
  "https://unpkg.com/@mediapipe/tasks-vision@1.3.0/wasm",
];
const MODELS = "https://storage.googleapis.com/mediapipe-models/";
const POSE = MODELS + "pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const SEGMENTATION = MODELS + "image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";

export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface BodyMask {
  width: number;
  height: number;
  pixels: Uint8Array<ArrayBuffer>;
}

export interface Observation {
  time: number;
  landmarks?: Landmark[];
  world?: Landmark[];
  mask?: BodyMask;
}

type Runtime = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

async function loadPose(signal: AbortSignal) {
  let lastError: unknown;
  for (const root of VISION_ROOTS) {
    const runtime = await FilesetResolver.forVisionTasks(root);
    for (const delegate of ["GPU", "CPU"] as const) {
      signal.throwIfAborted();
      try {
        const pose = await PoseLandmarker.createFromOptions(runtime, {
          baseOptions: { modelAssetPath: POSE, delegate },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        return { pose, runtime, delegate };
      } catch (error) {
        lastError = error;
      }
    }
  }
  throw lastError;
}

function loadSegmenter(runtime: Runtime, delegate: "GPU" | "CPU") {
  return ImageSegmenter.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: SEGMENTATION, delegate },
    runningMode: "VIDEO",
    outputCategoryMask: true,
    outputConfidenceMasks: false,
  });
}

export async function createVision(signal: AbortSignal, useMask: boolean) {
  const { pose, runtime, delegate } = await loadPose(signal);
  if (signal.aborted) {
    pose.close();
    signal.throwIfAborted();
  }

  let segmenter: ImageSegmenter | undefined;
  let nextMask = 0;
  // Don't delay first fit or run a second model on the UI-thread fallback.
  if (useMask) {
    void loadSegmenter(runtime, delegate).then((model) => {
      if (signal.aborted) model.close();
      else segmenter = model;
    }).catch(() => {
      // Devices with limited GPU memory keep the joint-based occlusion pass.
    });
  }
  signal.addEventListener("abort", () => {
    segmenter?.close();
    pose.close();
  }, { once: true });

  return (frame: HTMLVideoElement | ImageBitmap, time: number): Observation => {
    const sample: Observation = { time };
    pose.detectForVideo(frame, time, (result) => {
      sample.landmarks = result.landmarks[0];
      sample.world = result.worldLandmarks[0];
    });
    if (segmenter && sample.landmarks && time >= nextMask) {
      const start = performance.now();
      try {
        segmenter.segmentForVideo(frame, time, (result) => {
          const mask = result.categoryMask;
          if (!mask) return;
          const categories = mask.getAsUint8Array();
          // Convert class IDs into two linearly filterable channels before transfer.
          const pixels = new Uint8Array(categories.length * 2);
          for (let i = 0; i < categories.length; ++i) {
            const id = categories[i];
            if (id === 1 || id === 3) pixels[2 * i] = 255; // hair, face
            if (id === 2) pixels[2 * i + 1] = 255; // skin
          }
          sample.mask = { width: mask.width, height: mask.height, pixels };
        });
        nextMask = time + Math.max(85, (performance.now() - start) * 4);
      } catch {
        segmenter.close();
        segmenter = undefined;
      }
    }
    return sample;
  };
}
