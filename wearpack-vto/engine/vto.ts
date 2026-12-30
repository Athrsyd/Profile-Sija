export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface UpperBodyPose {
  leftShoulder: Vec3Tuple;
  rightShoulder: Vec3Tuple;
  leftElbow: Vec3Tuple;
  rightElbow: Vec3Tuple;
  leftHip: Vec3Tuple;
  rightHip: Vec3Tuple;
  confidence: number;
  source: 'camera' | 'demo';
}

export interface ClothSimParams {
  windStrength: number;
  clothStiffness: number;
  poseSmoothing: number;
  wireframe: boolean;
  cameraActive: boolean;
  mirrorCamera: boolean;
  demoMotion: 'idle' | 'wave' | 'twist' | 'reach';
  atlasResolution: 1024 | 2048;
}

export interface VtoPerfMetrics {
  fps: number;
  wasmStepMs: number;
  vertexCount: number;
  triangleCount: number;
  wasmBytes: number;
}
