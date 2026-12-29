/**
 * @param {(text:string)=>void} onText
 * @param {()=>void} onReady
 * @param {(error:Error)=>void} onError
 * @param {{base?:string,language?:string}} [options]
 */
export function listen(onText, onReady, onError, options = {}) {
  const worker = new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
  let stream,
    context,
    node,
    stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    worker.terminate();
    node?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    context?.close();
  }
  async function start() {
    context = new AudioContext({ sampleRate: 16000 });
    const resume = context.resume();
    const ready = new Promise((resolve, reject) => {
      worker.onerror = (event) => reject(Error(event.message));
      worker.onmessage = ({ data }) =>
        data.error ? reject(Error(data.error)) : resolve();
      worker.postMessage(options);
    });
    await Promise.all([
      resume,
      ready,
      context.audioWorklet.addModule(new URL("./mic.js", import.meta.url)),
    ]);
    if (stopped) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (stopped) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const fail = (error) => {
      if (!stopped) {
        stop();
        onError(error);
      }
    };
    stream.getAudioTracks()[0].onended = () => fail(Error("Микрофон отключён"));
    worker.onerror = (event) => fail(Error(event.message));
    worker.onmessage = ({ data }) =>
      data.error ? fail(Error(data.error)) : onText(data.text);
    node = new AudioWorkletNode(context, "voice-input", { channelCount: 1 });
    node.onprocessorerror = () => fail(Error("Ошибка аудиопотока"));
    node.port.onmessage = ({ data }) => {
      if (!stopped) worker.postMessage(data, [data.buffer]);
    };
    context.createMediaStreamSource(stream).connect(node);
    node.connect(context.destination);
    onReady();
  }
  start().catch((error) => {
    if (!stopped) {
      stop();
      onError(error);
    }
  });
  return stop;
}
