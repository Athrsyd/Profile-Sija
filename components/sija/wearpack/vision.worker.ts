import { createVision } from "./vision";

const controller = new AbortController();
const worker = self as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void;
};
let detect: Awaited<ReturnType<typeof createVision>>;

self.onmessage = ({ data }: MessageEvent<{ frame: ImageBitmap; time: number }>) => {
  try {
    const result = detect(data.frame, data.time);
    worker.postMessage(result, result.mask ? [result.mask.pixels.buffer] : []);
  } catch {
    worker.postMessage("failed");
  } finally {
    data.frame.close();
  }
};

createVision(controller.signal, true).then((run) => {
  detect = run;
  worker.postMessage("ready");
}).catch(() => worker.postMessage("failed"));
