/* Service worker that rebuilds the quantized ONNX model from GitHub-sized chunks.
 * GitHub's Contents API rejects the 67 MB model in one request, so the model is
 * stored as 8 MB parts. Transformers.js asks for model_quantized.onnx; this worker
 * fetches the parts, concatenates them, and returns a normal binary response.
 */
const SCOPE = self.registration.scope;
const MODEL_PATH = new URL("models/fake-news/onnx/model_quantized.onnx", SCOPE).href;
const PARTS_PATH = new URL("models/fake-news/model_parts.json", SCOPE).href;
const CACHE_NAME = "fake-news-model-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.href !== MODEL_PATH) return;
  event.respondWith(buildModelResponse());
});

async function buildModelResponse() {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(MODEL_PATH);
  if (cached) return cached;

  const parts = await fetch(PARTS_PATH).then((r) => r.json());
  const buffers = [];
  for (const part of parts) {
    const response = await fetch(new URL(`models/fake-news/onnx/${part}`, SCOPE));
    if (!response.ok) {
      throw new Error(`Failed to fetch model part ${part}: ${response.status}`);
    }
    buffers.push(await response.arrayBuffer());
  }
  const blob = new Blob(buffers, { type: "application/octet-stream" });
  const response = new Response(blob, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(blob.size),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
  try {
    await cache.put(MODEL_PATH, response.clone());
  } catch (error) {
    console.warn("Model cache failed", error);
  }
  return response;
}
