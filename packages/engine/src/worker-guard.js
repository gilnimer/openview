// Put before DuckDB's own worker code. The first message brings the database and its JSON part; after that the worker
// reaches nothing: no network, no other script.
{
  let wasm, json;
  addEventListener('message', e => {
    if (!e.data?.openview) return;
    e.stopImmediatePropagation();
    wasm = e.data.openview.wasm;
    json = URL.createObjectURL(new Blob([e.data.openview.json], { type: 'application/wasm' }));
  });
  const no = u => { throw new Error('there is no network here: ' + u); };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, u, ...rest) {
    if (!/\/json\.duckdb_extension\.wasm(\?|$)/.test(String(u))) no(u);
    return open.call(this, method, json, ...rest);
  };
  self.fetch = async u => (String(u?.url ?? u).endsWith('openview/duckdb.wasm') ? new Response(wasm, { headers: { 'content-type': 'application/wasm' } }) : no(u?.url ?? u));
  self.WebSocket = self.EventSource = self.importScripts = undefined;
}
