# Fake News Detector · DistilBERT

A static, browser-only fake-news classifier.

- Base model: `distilbert-base-uncased`
- Fine-tuned on: [`GonzaloA/fake_news`](https://huggingface.co/datasets/GonzaloA/fake_news)
- Label convention: **0 = Fake News, 1 = Real News**
- Test accuracy (Python checkpoint): 98.65% on 2,436 held-out examples
- Browser model: dynamic int8 quantized ONNX, evaluated at 98.73% on the same test split
- Inference: Transformers.js + ONNX Runtime Web (CPU WebAssembly), fully client-side

## Live demo

https://boilingpig.github.io/fake-news-distilbert-demo/

## How it works

The fine-tuned DistilBERT classifier was exported to ONNX and dynamically quantized
to int8. The page loads the quantized model and tokenizer from this repository and
runs inference locally with Transformers.js, so no server-side inference is needed.

## Local preview

```bash
python -m http.server 8081
```

Then open `http://127.0.0.1:8081/`.

## Notes

This is a course demonstration. The dataset mixes Reuters-style news with
hyperpartisan/clickbait articles, so the model can learn source-style cues rather
than general factuality. Do not use it as a fact-checking authority.
