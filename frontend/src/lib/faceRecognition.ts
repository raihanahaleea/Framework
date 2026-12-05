import * as faceapi from '@vladmandic/face-api';

let modelsLoaded = false;
let modelsLoadingPromise: Promise<void> | null = null;

export async function loadFaceModels(): Promise<void> {
  if (modelsLoaded) return;
  if (modelsLoadingPromise) return modelsLoadingPromise;

  modelsLoadingPromise = (async () => {
    try {
      const MODEL_URL = '/models';
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      modelsLoaded = true;
    } catch (err) {
      modelsLoadingPromise = null;
      throw err;
    }
  })();

  return modelsLoadingPromise;
}

export interface FaceExtractionResult {
  descriptor: number[];
  score: number;
}

export async function extractSingleFaceDescriptor(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
): Promise<FaceExtractionResult> {
  await loadFaceModels();

  const detections = await faceapi
    .detectAllFaces(
      input,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 320,
        scoreThreshold: 0.45,
      }),
    )
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  if (!detections || detections.length === 0) {
    throw new Error(
      'Wajah tidak terdeteksi di kamera. Pastikan wajah menghadap kamera dengan pencahayaan cukup.',
    );
  }

  if (detections.length > 1) {
    throw new Error(
      'Terdeteksi lebih dari 1 wajah di kamera. Pastikan hanya wajah Anda sendiri yang terlihat.',
    );
  }

  const det = detections[0];
  return {
    descriptor: Array.from(det.descriptor),
    score: Number(det.detection.score.toFixed(4)),
  };
}
