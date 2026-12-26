// Tells a browser where the command is, and which folders it may change. A browser starts only programs that such a file
// names, and only for the extension that the file names.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HOST } from './messages.ts';

/** The Open View extension. The `key` in its manifest gives it this id on every computer. */
export const EXTENSION = 'jjppjkehlmmecdljmgpnpkiohhehaido';
const APPS: Record<string, Partial<Record<NodeJS.Platform, string>>> = {
  chrome: { darwin: 'Library/Application Support/Google/Chrome', linux: '.config/google-chrome' },
  chromium: { darwin: 'Library/Application Support/Chromium', linux: '.config/chromium' },
  edge: { darwin: 'Library/Application Support/Microsoft Edge', linux: '.config/microsoft-edge' },
  brave: { darwin: 'Library/Application Support/BraveSoftware/Brave-Browser', linux: '.config/BraveSoftware/Brave-Browser' },
};
export const browsers = Object.keys(APPS);

/** The two files of one browser. `home` and `data`, the browser's own folder, are other ones in a test. */
export function places(browser: string, home = os.homedir(), data?: string) {
  if (!APPS[browser]) throw new Error(`no browser ${browser}. There is: ${browsers.join(', ')}`);
  const own = data ?? (APPS[browser][process.platform] && path.join(home, APPS[browser][process.platform]!));
  if (!own) throw new Error(`the setup does not know where ${browser} has its files on ${process.platform}`);
  return { host: path.join(own, 'NativeMessagingHosts', HOST + '.json'), script: path.join(home, '.openview', `dreamteamer-${browser}.sh`), own };
}
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;

export function setup(browser: string, folders: string[], command: string, home?: string, data?: string): string[] {
  const { host, script, own } = places(browser, home, data);
  if (!fs.existsSync(own)) throw new Error(`${browser} is not on this computer: there is no ${own}`);
  if (!folders.length) throw new Error('name one folder or more that it may change');
  const full = folders.map(f => {
    if (!fs.existsSync(f) || !fs.statSync(f).isDirectory()) throw new Error(`there is no folder ${f}`);
    const r = fs.realpathSync(f);
    if ((os.homedir() + path.sep).startsWith(r === path.sep ? r : r + path.sep)) throw new Error(`${r} holds too much. Name the folder of a project`);
    return r;
  });
  fs.mkdirSync(path.dirname(host), { recursive: true }); fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, `#!/bin/sh\n# Made by: openview-dreamteamer setup ${browser}\nexec ${[process.execPath, command, 'run', ...full].map(quote).join(' ')}\n`);
  fs.chmodSync(script, 0o755);
  fs.writeFileSync(host, JSON.stringify({ name: HOST, description: 'Open View: changes records of dreamteamer projects', path: script, type: 'stdio', allowed_origins: [`chrome-extension://${EXTENSION}/`] }, null, 2) + '\n');
  return [host, script];
}
export function remove(browser: string, home?: string, data?: string): string[] {
  const { host, script } = places(browser, home, data);
  return [host, script].filter(f => { const is = fs.existsSync(f); if (is) fs.unlinkSync(f); return is; });
}
