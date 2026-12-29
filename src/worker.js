import { createTinyASR } from "./asr.js";
let session;
self.onmessage = async ({ data }) => {
  try {
    if (!session) {
      const transcribe = await createTinyASR(data.base, data.language);
      session = transcribe.stream();
      self.postMessage({ ready: true });
      return;
    }
    for (const event of session.push(data)) {
      if (event.type === "commit") {
        const text = event.words
          .map((word, i) => (i && !word.join ? " " : "") + word.text)
          .join("");
        if (text) self.postMessage({ text });
      }
    }
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
