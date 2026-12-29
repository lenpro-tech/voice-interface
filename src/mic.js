class Microphone extends AudioWorkletProcessor {
  // At 16 kHz, post 100 ms of mono PCM per message.
  buffer = new Float32Array(1600);
  offset = 0;
  process(inputs) {
    const samples = inputs[0][0];
    if (!samples) return true;
    for (const sample of samples) {
      this.buffer[this.offset++] = sample;
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer, [this.buffer.buffer]);
        this.buffer = new Float32Array(1600);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("voice-input", Microphone);
