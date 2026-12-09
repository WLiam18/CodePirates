import { createHash } from "node:crypto";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";

await mkdir("public/monaco", { recursive: true });
await cp("node_modules/monaco-editor/min/vs", "public/monaco/vs", {
  recursive: true,
});

const proctorAssets = "public/proctor";
const models = [
  {
    file: "face.tflite",
    path: "face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
    sha256: "b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f",
  },
  {
    file: "items.tflite",
    path: "object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite",
    sha256: "0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb",
  },
];

await Promise.all(["models", "vision", "ocr"].map((directory) =>
  mkdir(proctorAssets + "/" + directory, { recursive: true }),
));

await Promise.all([
  cp("node_modules/@mediapipe/tasks-vision/wasm", proctorAssets + "/vision", { recursive: true }),
  cp("node_modules/tesseract.js/dist/worker.min.js", proctorAssets + "/ocr/worker.min.js"),
  cp("node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt", proctorAssets + "/ocr/worker.min.js.LICENSE.txt"),
  cp("node_modules/tesseract.js-core/LICENSE", proctorAssets + "/ocr/LICENSE"),
  cp("node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", proctorAssets + "/ocr/eng.traineddata.gz"),
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((variant) => {
    const name = "tesseract-core-" + variant + ".wasm.js";
    return cp("node_modules/tesseract.js-core/" + name, proctorAssets + "/ocr/" + name);
  }),
  ...models.map(async (model) => {
    const target = proctorAssets + "/models/" + model.file;
    const checksum = (bytes) => createHash("sha256").update(bytes).digest("hex");
    const existing = await readFile(target).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (existing && checksum(existing) === model.sha256) return;
    const response = await fetch("https://storage.googleapis.com/mediapipe-models/" + model.path, {
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error("Could not download " + model.file + " (" + response.status + ")");
    const contents = Buffer.from(await response.arrayBuffer());
    if (checksum(contents) !== model.sha256) throw new Error("Checksum mismatch for " + model.file);
    await writeFile(target, contents);
  }),
]);
