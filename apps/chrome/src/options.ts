import { allowed, forbid } from './allowed.ts';
const $ = (id: string) => document.getElementById(id)!;
const on = await chrome.extension.isAllowedFileSchemeAccess();
$('files').textContent = on ? 'Ready. Open a .view.tsx file of this computer in Chrome.'
  : `Chrome does not let this extension read files yet. Go to chrome://extensions/?id=${chrome.runtime.id} and turn on "Allow access to file URLs".`;
async function show() {
  const folders = await allowed();
  $('folders').replaceChildren(...folders.map(f => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = 'Remove'; b.onclick = async () => { await forbid(f); show(); }; li.append(f, b); return li; }));
  if (!folders.length) $('folders').textContent = 'None yet. The first view that you open asks.';
}
show();
