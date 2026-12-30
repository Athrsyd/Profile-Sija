import { createVision, type Task } from "./vision";

const worker = self as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void;
};
type Request = { task: Task; cpuOnly: boolean } | { frame: ImageBitmap; time: number };
let detect: Awaited<ReturnType<typeof createVision>>;

// Each instance owns just one MediaPipe graph. A slow segmentation frame
// cannot block pose delivery. terminate() releases that worker's graph.
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if ("task" in data) {
    createVision(data.task, new AbortController().signal, data.cpuOnly).then(run => {
      detect = run;
      worker.postMessage("ready");
    }).catch(() => worker.postMessage("failed"));
    return;
  }
  try {
    const result = detect(data.frame, data.time);
    worker.postMessage(result, result.mask ? [result.mask.pixels.buffer] : []);
  } catch {
    worker.postMessage("failed");
  } finally {
    data.frame.close();
  }
};
