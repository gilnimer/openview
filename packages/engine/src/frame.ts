// The closed frame a view runs in. It has no address of its own, no network and no storage. The only way out is a
// message to the engine.
import type { Look } from './types.ts';

const POLICY = "default-src 'none'; script-src SCRIPTS; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; font-src data:; form-action 'none'; base-uri 'none'";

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
      document.documentElement.dataset.look = look.text ? 'given' : 'own';   // for a view with colours of its own: did the software give its colours?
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

export function frameText(o: { framework: string; view: string; look?: Look; nonce?: string; start: { file: string; values: Record<string, unknown> } }): string {
  const script = (js: string) => `<script${o.nonce ? ` nonce="${o.nonce}"` : ''}>${safe(js)}</script>`;
  const policy = POLICY.replace('SCRIPTS', o.nonce ? `'nonce-${o.nonce}'` : "'unsafe-inline'");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${LOOK}</style></head><body><div id="root"></div>`
    + script(LOADER) + script(o.framework) + script(o.view) + script(`openview.look(${JSON.stringify(o.look ?? {})})`) + script(`openview.start(${JSON.stringify(o.start)})`) + '</body></html>';
}
