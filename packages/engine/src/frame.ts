// The closed frame a view runs in. It has no address of its own, no network and no storage. The only way out is a
// message to the engine.
import type { Look } from './types.ts';

const POLICY = "default-src 'none'; script-src SCRIPTS; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; font-src data:; form-action 'none'; base-uri 'none'";

/** Runs in the frame, before the view: gives the keys that a person presses to the software around it, which gets no keys while
 *  the frame has the focus. The view cannot press a key itself: the way out is a port that only this code holds, and it takes
 *  what it needs from the browser before the view can change it. A key that the view uses, with preventDefault, stays in the view.
 *  The keys that edit text act here, on what is selected in the view. On a Mac the software would do that too, and not find the frame. */
const KEYS = `{
  const { port1, port2 } = new MessageChannel(), tell = port1.postMessage.bind(port1), later = setTimeout.bind(globalThis), run = document.execCommand.bind(document), mac = navigator.platform.startsWith('Mac');
  const get = (type, k) => Function.prototype.call.bind(Object.getOwnPropertyDescriptor(type.prototype, k).get);
  const read = ['key', 'code', 'keyCode', 'shiftKey', 'altKey', 'ctrlKey', 'metaKey', 'repeat'].map(k => [k, get(KeyboardEvent, k)]), used = get(Event, 'defaultPrevented');
  const EDIT = { a: 'selectAll', c: 'copy', x: 'cut', v: 'paste', z: 'undo', y: 'redo' };
  const hear = type => addEventListener(type, e => {
    if (!e.isTrusted) return;
    const key = { __proto__: null, type };
    for (let i = 0; i < read.length; i++) key[read[i][0]] = read[i][1](e);
    const k = key.key.length === 1 ? key.key.toLowerCase() : '', edit = (mac ? key.metaKey && !key.ctrlKey : key.ctrlKey && !key.metaKey) && !key.altKey && (key.shiftKey ? k === 'z' && 'redo' : EDIT[k]);
    if (!edit) later(() => { if (!used(e)) tell(key); });   // after the view had its turn
    else if (mac && type === 'keydown' && !used(e)) run(edit);   // at once: the next key can be a letter
  });
  hear('keydown'); hear('keyup');
  // when the focus comes back from the software, the field that had it gets it again
  let field = null;
  addEventListener('focusout', e => { field = e.target; later(() => { if (document.hasFocus()) field = null; }); });
  addEventListener('focus', () => { if (field?.isConnected) field.focus({ preventScroll: true }); field = null; });
  parent.postMessage({ openview: 1, is: 'keys' }, '*', [port2]);
}`;

/** Runs in the frame, before anything else: the files of the view, and how one file gets another. */
const LOADER = `{
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel']) delete globalThis[k];
  const done = new Map();
  globalThis.openview = {
    modules: {}, outside: {}, files: {}, onView() {},
    style(css) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); },
    look(look) {
      const r = document.documentElement.style;
      for (const k of ['text', 'quiet', 'back', 'raised', 'line', 'accent', 'good', 'warn', 'bad', 'font', 'font-fixed']) look[k] ? r.setProperty('--ov-' + k, look[k]) : r.removeProperty('--ov-' + k);
      r.colorScheme = look.scheme ?? '';
    },
    load(file) {
      if (done.has(file)) return done.get(file).exports;
      const [imports, run] = openview.files[file], module = { exports: {} };
      done.set(file, module);
      run(name => { const to = imports[name]; return openview.modules[to] ?? openview.outside[to] ?? openview.load(to); }, module, module.exports);
      if (/\\.view\\.[jt]sx?$/.test(file)) openview.onView(module.exports.default, file);
      return module.exports;
    },
  };
  addEventListener('message', e => { if (e.source === parent && e.data?.openview === 1 && e.data.is === 'look') openview.look(e.data.look); });
}`;

const LOOK = `:root{color-scheme:light dark;--ov-text:light-dark(#1f2328,#e6edf3);--ov-quiet:light-dark(#656d76,#8d96a0);--ov-back:light-dark(#fff,#0d1117);--ov-raised:light-dark(#f6f8fa,#161b22);--ov-line:light-dark(#d0d7de,#30363d);
--ov-accent:light-dark(#0969da,#4493f8);--ov-good:light-dark(#1a7f37,#3fb950);--ov-warn:light-dark(#9a6700,#d29922);--ov-bad:light-dark(#cf222e,#f85149);--ov-font:system-ui,sans-serif;--ov-font-fixed:ui-monospace,Menlo,monospace}
*{box-sizing:border-box}html,body{margin:0;background:var(--ov-back);color:var(--ov-text);font:14px/1.45 var(--ov-font)}`;

const safe = (js: string) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

export function frameText(o: { host: string; framework: string; view: string; look?: Look; nonce?: string; keys: boolean; start: { file: string; values: Record<string, unknown> } }): string {
  const script = (js: string) => `<script${o.nonce ? ` nonce="${o.nonce}"` : ''}>${safe(js)}</script>`;
  const policy = POLICY.replace('SCRIPTS', o.nonce ? `'nonce-${o.nonce}'` : "'unsafe-inline'");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${LOOK}</style></head><body><div id="root"></div>`
    + (o.keys ? script(KEYS) : '') + script(LOADER) + script(`document.documentElement.dataset.host = openview.host = ${JSON.stringify(o.host)}`) + script(o.framework) + script(o.view) + script(`openview.look(${JSON.stringify(o.look ?? {})})`) + script(`openview.start(${JSON.stringify(o.start)})`) + '</body></html>';
}
