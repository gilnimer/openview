// Put before DuckDB's own worker code. The first message brings the database and its parts, one for each format that it keeps
// apart; after that the worker reaches nothing: no network, no other script.
{
  let wasm, parts = {};
  addEventListener('message', e => {
    if (!e.data?.openview) return;
    e.stopImmediatePropagation();
    wasm = e.data.openview.wasm;
    for (const [name, bytes] of Object.entries(e.data.openview.parts)) parts[name] = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));
  });
  const no = u => { throw new Error('there is no network here: ' + u); };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, u, ...rest) {
    const name = /\/(\w+)\.duckdb_extension\.wasm(\?|$)/.exec(String(u))?.[1];
    if (!name || !Object.hasOwn(parts, name)) no(u);
    return open.call(this, method, parts[name], ...rest);
  };
  self.fetch = async u => (String(u?.url ?? u).endsWith('openview/duckdb.wasm') ? new Response(wasm, { headers: { 'content-type': 'application/wasm' } }) : no(u?.url ?? u));
  self.WebSocket = self.EventSource = self.importScripts = undefined;
}
