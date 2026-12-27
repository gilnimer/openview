// On a view file of this computer, of GitHub or of Bitbucket: the view, over its code. The address says what the view was given, after
// the #, so Back, Reload and a copied address work.
import { toAddress } from '@openview/engine/address';

let frame: HTMLIFrameElement | null = null;
const button = document.createElement('button');
button.textContent = 'Show the view';
button.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147483647;font:13px system-ui,sans-serif;padding:6px 14px;border-radius:8px;border:1px solid GrayText;background:Canvas;color:CanvasText;cursor:pointer';
const show = (view: boolean) => { frame!.style.display = view ? 'block' : 'none'; button.style.display = view ? 'none' : 'block'; };
button.onclick = () => show(true);

function draw() {
  frame?.remove();
  frame = document.createElement('iframe');
  frame.title = 'Open View';
  frame.src = chrome.runtime.getURL('view.html') + '?' + new URLSearchParams({ origin: location.origin, file: decodeURIComponent(location.pathname), given: location.hash.slice(1) });
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483646;background:Canvas';
  document.documentElement.append(frame, button);
  show(true);
}
addEventListener('message', e => {
  if (e.source !== frame?.contentWindow) return;
  const m = e.data;
  if (m?.openview === 'code') show(false);
  if (m?.openview === 'title') document.title = String(m.title);
  if (m?.openview === 'go') location.href = location.origin + String(m.file).split('/').map(encodeURIComponent).join('/') + (Object.keys(m.values).length ? '#' + toAddress(m.values) : '');
});
addEventListener('hashchange', () => frame?.contentWindow?.postMessage({ openview: 'given', given: location.hash.slice(1) }, chrome.runtime.getURL('').slice(0, -1)));
draw();
