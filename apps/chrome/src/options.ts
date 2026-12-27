import { allowed, forbid, forbidWrite, writes } from './allowed.ts';
const $ = (id: string) => document.getElementById(id)!;
const on = await chrome.extension.isAllowedFileSchemeAccess();
$('files').textContent = on ? 'Ready. Open a .view.tsx file of this computer in Chrome.'
  : `Chrome does not let this extension read files yet. Go to chrome://extensions/?id=${chrome.runtime.id} and turn on "Allow access to file URLs".`;
const line = (text: string, remove: () => Promise<unknown>) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = 'Remove'; b.onclick = async () => { await remove(); show(); }; li.append(text, b); return li; };
async function show() {
  const folders = await allowed(), may = await writes();
  $('folders').replaceChildren(...folders.map(f => line(f, () => forbid(f))));
  if (!folders.length) $('folders').textContent = 'None yet. The first view that you open asks.';
  $('writes').replaceChildren(...may.map(w => { const [view, name, , make] = JSON.parse(w); return line(`${view} may ${make ? 'make new files in' : 'change'} ${name}`, () => forbidWrite(w)); }));
  if (!may.length) $('writes').textContent = 'None. A view asks before its first change.';
}
show();

const bitbucket = { origins: ['https://bitbucket.org/*'] }, button = $('bitbucket');
const label = async () => { button.textContent = await chrome.permissions.contains(bitbucket) ? 'Turn off' : 'Turn on'; };
button.onclick = async () => { await (button.textContent === 'Turn on' ? chrome.permissions.request(bitbucket) : chrome.permissions.remove(bitbucket)); if (!await chrome.permissions.contains(bitbucket)) await caches.delete('bitbucket'); label(); };
label();
