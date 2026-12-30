import type { UpperBodyPose } from '../types/vto';

interface WearpackWasmExports {
  memory: WebAssembly.Memory;
  wearpack_init(): number;
  wearpack_vertex_count(): number;
  wearpack_index_count(): number;
  wearpack_positions_ptr(): number;
  wearpack_normals_ptr(): number;
  wearpack_uvs_ptr(): number;
  wearpack_indices_ptr(): number;
  wearpack_set_pose(
    lsx: number, lsy: number, lsz: number,
    rsx: number, rsy: number, rsz: number,
    lex: number, ley: number, lez: number,
    rex: number, rey: number, rez: number,
    lhx: number, lhy: number, lhz: number,
    rhx: number, rhy: number, rhz: number,
    smoothing: number,
  ): void;
  wearpack_step(dt: number, windStrength: number, clothStiffness: number): void;
  wearpack_reset_pose(): void;
}

export class WearpackWasmBridge {
  private exports: WearpackWasmExports;
  private cachedBuffer: ArrayBuffer | null = null;
  private posView: Float32Array | null = null;
  private normView: Float32Array | null = null;
  private uvView: Float32Array | null = null;
  private idxView: Uint32Array | null = null;

  public readonly vertexCount: number;
  public readonly indexCount: number;
  public readonly wasmBytes: number;

  private constructor(exports: WearpackWasmExports, wasmBytes: number) {
    this.exports = exports;
    this.wasmBytes = wasmBytes;
    this.vertexCount = exports.wearpack_init();
    this.indexCount = exports.wearpack_index_count();
    this.refreshViews();
  }

  static async load(wasmUrl = '/wasm/wearpack_core.wasm'): Promise<WearpackWasmBridge> {
    const response = await fetch(wasmUrl);
    if (!response.ok) {
      throw new Error(`Gagal memuat WASM (${response.status}): ${wasmUrl}`);
    }
    const bytes = await response.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const exports = instance.exports as unknown as WearpackWasmExports;
    return new WearpackWasmBridge(exports, bytes.byteLength);
  }

  private refreshViews(): void {
    const buf = this.exports.memory.buffer;
    if (this.cachedBuffer === buf && this.posView && this.normView && this.uvView && this.idxView) {
      return;
    }
    this.cachedBuffer = buf;
    this.posView = new Float32Array(
      buf,
      this.exports.wearpack_positions_ptr(),
      this.vertexCount * 3,
    );
    this.normView = new Float32Array(
      buf,
      this.exports.wearpack_normals_ptr(),
      this.vertexCount * 3,
    );
    this.uvView = new Float32Array(
      buf,
      this.exports.wearpack_uvs_ptr(),
      this.vertexCount * 2,
    );
    this.idxView = new Uint32Array(
      buf,
      this.exports.wearpack_indices_ptr(),
      this.indexCount,
    );
  }

  get positions(): Float32Array {
    this.refreshViews();
    return this.posView!;
  }

  get normals(): Float32Array {
    this.refreshViews();
    return this.normView!;
  }

  get uvs(): Float32Array {
    this.refreshViews();
    return this.uvView!;
  }

  get indices(): Uint32Array {
    this.refreshViews();
    return this.idxView!;
  }

  setPose(pose: UpperBodyPose, smoothing: number): void {
    this.exports.wearpack_set_pose(
      pose.leftShoulder.x, pose.leftShoulder.y, pose.leftShoulder.z,
      pose.rightShoulder.x, pose.rightShoulder.y, pose.rightShoulder.z,
      pose.leftElbow.x, pose.leftElbow.y, pose.leftElbow.z,
      pose.rightElbow.x, pose.rightElbow.y, pose.rightElbow.z,
      pose.leftHip.x, pose.leftHip.y, pose.leftHip.z,
      pose.rightHip.x, pose.rightHip.y, pose.rightHip.z,
      smoothing,
    );
  }

  step(dt: number, windStrength: number, clothStiffness: number): void {
    this.exports.wearpack_step(dt, windStrength, clothStiffness);
  }

  resetPose(): void {
    this.exports.wearpack_reset_pose();
  }

  dispose(): void {
    this.cachedBuffer = null;
    this.posView = null;
    this.normView = null;
    this.uvView = null;
    this.idxView = null;
  }
}
