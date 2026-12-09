import type { Detection } from "@mediapipe/tasks-vision";

export type FacePosition = "positioned" | "adjust" | "missing" | "multiple" | "turned";
export type SceneSignal = "face_missing" | "multiple_faces" | "head_turned" | "phone_visible" | "material_visible";
export type FaceBox = NonNullable<Detection["boundingBox"]>;

export function assessFaces(detections: Detection[], width: number): { position: FacePosition; boxes: FaceBox[] } {
  const faces = detections.flatMap((detection) => {
    const box = detection.boundingBox;
    return box && box.width >= width * 0.09 ? [{ box, points: detection.keypoints }] : [];
  });
  const boxes = faces.map(({ box }) => box);
  if (faces.length === 0) return { position: "missing", boxes };
  if (faces.length > 1) return { position: "multiple", boxes };

  const { box, points } = faces[0];
  const [rightEye, leftEye, nose] = points ?? [];
  if (rightEye && leftEye && nose) {
    const eyeDistance = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const midEyeX = (rightEye.x + leftEye.x) / 2;
    if (eyeDistance >= 0.035 && Math.abs(nose.x - midEyeX) / eyeDistance > 0.44) {
      return { position: "turned", boxes };
    }
  }
  const centered = box.width >= width * 0.13 && Math.abs((box.originX + box.width / 2) / width - 0.5) < 0.26;
  return { position: centered ? "positioned" : "adjust", boxes };
}

export function assessItems(detections: Detection[], width: number, height: number) {
  const labels = new Set<string>();
  for (const detection of detections) {
    const box = detection.boundingBox;
    if (!box || box.width * box.height < width * height * 0.008) continue;
    for (const category of detection.categories) {
      if (category.score >= 0.62) labels.add(category.categoryName.toLowerCase());
    }
  }
  return { phone: labels.has("cell phone"), book: labels.has("book") };
}

export function hasReadablePrint(text: string, confidence: number) {
  const words = text.match(/[A-Za-z]{3,}/g) ?? [];
  return confidence >= 75 && words.length >= 3 && words.reduce((total, word) => total + word.length, 0) >= 14;
}

export function isDeveloperToolsShortcut(event: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">) {
  if (event.key === "F12") return true;
  const inspectorKey = ["KeyI", "KeyJ", "KeyC", "KeyK"].includes(event.code);
  return inspectorKey && ((event.ctrlKey && event.shiftKey && !event.altKey) || (event.metaKey && event.altKey));
}
