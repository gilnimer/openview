// Put after Go's own script (wasm_exec.js). The first message brings the program; each other one is a call of it, in order.
// It works with what it is given and reaches nothing: no network, no other script.
self.fetch = self.XMLHttpRequest = self.WebSocket = self.EventSource = self.importScripts = undefined;
let ready;
self.onmessage = async ({ data }) => {
  if (data.program) {
    ready = (async () => {
      const wasm = new Response(new Blob([data.program]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/wasm' } });
      const go = new Go(), { instance } = await WebAssembly.instantiateStreaming(wasm, go.importObject);
      go.run(instance);
    })();
    ready.catch(() => {});   // the first call says it
    return;
  }
  try { await ready; self.postMessage({ id: data.id, out: self.render[data.call](data.input) }); }
  catch (e) { self.postMessage({ id: data.id, out: JSON.stringify({ error: `Helm and Kustomize did not start: ${e.message ?? e}` }) }); }
};
