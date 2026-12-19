import { env, pipeline } from "./lib/transformers.min.js";

// Keep every asset local so the demo works on a static host without CORS or
// third-party CDN dependencies.
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL("./models/", window.location.href).href;
env.backends.onnx.wasm.wasmPaths = new URL("./lib/", window.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
env.useBrowserCache = true;

const EXAMPLES = [
  {
    label: "Moon-cheese claim",
    text: "BREAKING: Scientists confirm the moon is made entirely of cheese and NASA has secretly been hiding it for decades.",
  },
  {
    label: "Central-bank report",
    text: "The central bank raised interest rates by 25 basis points on Thursday, citing continued inflationary pressure and a resilient labour market.",
  },
  {
    label: "Campaign headline",
    text: "YIKES! HILLARY CAMPAIGN In State Of Panic…Campaign Events Being Cancelled Due To Lack Of Volunteers [VIDEO] The enthusiasm for Hillary is well underwhelming to say the least. Two of Hillary s campaign events in Akron, OH were cancelled today due to lack of volunteers (interest in her campaign).Watch:",
  },
  {
    label: "Reuters report",
    text: "Trump jump starts search for FBI chief with two interviews WASHINGTON (Reuters) - President Donald Trump on Tuesday was scheduled to interview two candidates to replace James Comey as head of the FBI, former agency No. 2 James Pistole and former Assistant Attorney General Chris Wray, the White House said.",
  },
];

const textEl = document.getElementById("news-text");
const detectBtn = document.getElementById("detect-btn");
const clearBtn = document.getElementById("clear-btn");
const resultEl = document.getElementById("result");
const fakeBar = document.getElementById("fake-bar");
const realBar = document.getElementById("real-bar");
const fakeScore = document.getElementById("fake-score");
const realScore = document.getElementById("real-score");
const statusEl = document.getElementById("status");
const progressBar = document.getElementById("progress-bar");
const exampleList = document.getElementById("example-list");

let classifier = null;

function setStatus(text, cls = "") {
  statusEl.textContent = text;
  statusEl.className = `status ${cls}`.trim();
}

function setProgress(percent) {
  progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

function resetOutput() {
  resultEl.className = "result empty";
  resultEl.innerHTML =
    '<div class="empty-icon">📰</div><div class="empty-text">Enter a news text to get a prediction.</div>';
  fakeBar.style.width = "0%";
  realBar.style.width = "0%";
  fakeScore.textContent = "—";
  realScore.textContent = "—";
  window.__lastResult = null;
}

function renderResult(label, fake, real) {
  const fakeIsTop = label.toLowerCase().includes("fake");
  const topScore = fakeIsTop ? fake : real;
  const topLabel = fakeIsTop ? "Fake News" : "Real News";
  const topLabelZh = fakeIsTop ? "虚假新闻" : "真实新闻";
  resultEl.className = "result";
  resultEl.innerHTML = `
    <p class="result-label ${fakeIsTop ? "fake" : "real"}">${topLabel}</p>
    <div class="result-sub">${topLabelZh}</div>
    <div class="result-confidence">Confidence <strong>${(topScore * 100).toFixed(2)}%</strong></div>
  `;
  fakeBar.style.width = `${(fake * 100).toFixed(2)}%`;
  realBar.style.width = `${(real * 100).toFixed(2)}%`;
  fakeScore.textContent = `${(fake * 100).toFixed(1)}%`;
  realScore.textContent = `${(real * 100).toFixed(1)}%`;
  window.__lastResult = { label: topLabel, confidence: topScore, fake, real };
}

async function prepareModelWorker() {
  if (!("serviceWorker" in navigator)) return false;
  try {
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 12000);
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
    }
    window.__swReady = Boolean(navigator.serviceWorker.controller);
    return window.__swReady;
  } catch (error) {
    console.warn("Service worker registration failed", error);
    return false;
  }
}

async function loadModel() {
  try {
    setStatus("Loading tokenizer and quantized model (about 67 MB)…");
    setProgress(0);
    classifier = await pipeline("text-classification", "fake-news", {
      quantized: true,
      progress_callback: (event) => {
        if (!event || !event.status) return;
        if (event.status === "progress" && event.total) {
          const pct = (event.loaded / event.total) * 100;
          setProgress(pct);
          setStatus(`Downloading ${event.file || "model"}… ${pct.toFixed(1)}%`);
        } else if (event.status === "ready" || event.status === "done") {
          setProgress(100);
        }
      },
    });
    setProgress(100);
    detectBtn.disabled = false;
    setStatus("Model ready · 67 MB int8 ONNX · runs locally in your browser", "ready");
    window.__modelReady = true;
  } catch (err) {
    console.error(err);
    detectBtn.disabled = true;
    setStatus("Model failed to load. Check the browser console and reload.", "error");
    window.__modelError = String(err);
  }
}

async function detect() {
  const text = textEl.value.trim();
  if (!text) {
    resetOutput();
    setStatus("Please enter a news headline or article first.");
    return;
  }
  if (!classifier) return;

  detectBtn.disabled = true;
  detectBtn.textContent = "Detecting…";
  try {
    const outputs = await classifier(text, { topk: 2 });
    const list = Array.isArray(outputs) ? outputs : [outputs];
    const fake = list.find((x) => String(x.label).toLowerCase().includes("fake"));
    const real = list.find((x) => String(x.label).toLowerCase().includes("real"));
    const fakeScoreValue = fake ? Number(fake.score) : 0;
    const realScoreValue = real ? Number(real.score) : 0;
    const predicted = fakeScoreValue >= realScoreValue ? "Fake News" : "Real News";
    renderResult(predicted, fakeScoreValue, realScoreValue);
    setStatus("Prediction complete · int8 ONNX · runs locally in your browser", "ready");
  } catch (err) {
    console.error(err);
    setStatus("Inference failed. Check the browser console.", "error");
  } finally {
    detectBtn.disabled = false;
    detectBtn.textContent = "Detect";
  }
}

function buildExamples() {
  for (const example of EXAMPLES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "example-btn";
    btn.textContent = example.label;
    btn.addEventListener("click", () => {
      textEl.value = example.text;
      textEl.focus();
      resetOutput();
      setStatus("Example loaded. Click Detect.");
    });
    exampleList.appendChild(btn);
  }
}

buildExamples();
resetOutput();
detectBtn.addEventListener("click", detect);
clearBtn.addEventListener("click", () => {
  textEl.value = "";
  resetOutput();
  setStatus(classifier ? "Model ready · enter a news text to start." : "Loading model…");
  textEl.focus();
});
textEl.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") detect();
});

(async () => {
  await prepareModelWorker();
  await loadModel();
})();
