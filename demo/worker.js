import { createTinyASR } from "../src/asr.js";
let transcribe;
self.onmessage = async ({ data }) => {
  try {
    transcribe ??= await createTinyASR();
    self.postMessage({ text: transcribe(data) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
