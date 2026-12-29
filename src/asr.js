async function asset(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error(url + " HTTP " + response.status);
  const data = await response.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (bytes[0] !== 31 || bytes[1] !== 139) return data;
  return new Response(
    new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}

export async function createTinyASR(base = "/asr/", language = "ru") {
  const [wasm, model, vad] = await Promise.all(
    ["tinyasr.wasm", "en-ru-uk.tzf.gz", "silero_vad.onnx.gz"].map((name) =>
      asset(base + name),
    ),
  );
  const {
    instance: { exports: x },
  } = await WebAssembly.instantiate(wasm, {
    env: { now: () => performance.now() / 1000 },
  });
  const memory = () => new Uint8Array(x.memory.buffer);
  function read(pointer) {
    const bytes = memory();
    return new TextDecoder().decode(
      bytes.subarray(pointer, bytes.indexOf(0, pointer)),
    );
  }
  function put(data) {
    const address = x.tinyasr_alloc(data.byteLength);
    if (!address) throw Error("tinyasr allocation failed");
    memory().set(
      new Uint8Array(
        data.buffer ?? data,
        data.byteOffset ?? 0,
        data.byteLength,
      ),
      address,
    );
    return address;
  }
  function open(data, callback) {
    const pointers = data.map(put);
    const error = x.tinyasr_alloc(512);
    try {
      const result = callback(...pointers, error, 512);
      if (!result) throw Error(read(error));
      return result;
    } finally {
      pointers.forEach((p, i) => x.tinyasr_dealloc(p, data[i].byteLength));
      x.tinyasr_dealloc(error, 512);
    }
  }
  const engine = open([model, vad], (a, b, e, n) =>
    x.tinyasr_load(a, model.byteLength, b, vad.byteLength, e, n),
  );
  /** @param {Float32Array} pcm Mono, 16 kHz */
  function transcribe(pcm) {
    const file = open(
      [new TextEncoder().encode(language + "\0")],
      (lang, e, n) => x.tinyasr_file_new(engine, lang, 4, e, n),
    );
    const words = [];
    function drain() {
      for (
        let ptr = x.tinyasr_file_next(file);
        ptr;
        ptr = x.tinyasr_file_next(file)
      )
        words.push(...JSON.parse(read(ptr)));
    }
    try {
      for (let i = 0; i < pcm.length; i += 80000) {
        const chunk = pcm.subarray(i, i + 80000);
        const address = put(chunk);
        try {
          x.tinyasr_file_push(file, address, chunk.length);
        } finally {
          x.tinyasr_dealloc(address, chunk.byteLength);
        }
        drain();
      }
      x.tinyasr_file_finish(file);
      drain();
      return words.map((w, i) => (i && !w.join ? " " : "") + w.text).join("");
    } finally {
      x.tinyasr_file_free(file);
    }
  }

  transcribe.stream = () => {
    const session = open(
      [new TextEncoder().encode(language + "\0")],
      (lang, e, n) =>
        x.tinyasr_session_new(engine, lang, x.tinyasr_clock(), 4, 0, e, n),
    );
    let closed = false;
    return {
      /** @param {Float32Array} pcm Mono, 16 kHz */
      push(pcm) {
        if (closed) throw Error("Session closed");
        const address = put(pcm);
        try {
          return JSON.parse(
            read(x.tinyasr_session_push(session, address, pcm.length)),
          );
        } finally {
          x.tinyasr_dealloc(address, pcm.byteLength);
        }
      },
      close() {
        if (!closed) x.tinyasr_session_free(session);
        closed = true;
      },
    };
  };
  return transcribe;
}
