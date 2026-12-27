// A version, from the check to the stores. One version for everything here, and a git tag v<version> for each.
//
//   node release.mjs make 0.2.0     checks, tests, sets the version, commits, and tags. Nothing leaves this computer
//   git push origin main v0.2.0
//   node release.mjs npm            publishes the packages to npm
//   node release.mjs github         puts both extensions on GitHub, where SETUP.md gets them
//   node release.mjs vscode         makes the file for the VS Code Marketplace: a person uploads it
//   node release.mjs chrome         makes the file for the Chrome Web Store: a person uploads it
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGES } from './pack.mjs';

const at = (...p) => path.join(import.meta.dirname, ...p), read = f => fs.readFileSync(at(f), 'utf8');
const run = (command, ...args) => execFileSync(command, args, { cwd: at(), stdio: 'inherit' });
const git = (...args) => execFileSync('git', args, { cwd: at(), encoding: 'utf8' }).trim();
const stop = why => { console.error(why); process.exit(1); };
const VERSIONED = ['package.json', ...PACKAGES.map(p => `packages/${p}/package.json`), 'apps/vscode/package.json', 'apps/chrome/package.json'];

/** The Chrome extension as a zip. The store has the key of its extensions, and gives it to each one; a copy that a person loads
 *  needs the key, because the writer starts only for the id that the key gives. */
const chromeZip = (zip, withKey) => {
  const to = at('dist/chrome'), manifest = path.join(to, 'manifest.json');
  fs.rmSync(to, { recursive: true, force: true }); fs.rmSync(zip, { force: true }); fs.mkdirSync(path.dirname(zip), { recursive: true });
  fs.cpSync(at('apps/chrome/dist'), to, { recursive: true });
  const { key, ...rest } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  if (!withKey) fs.writeFileSync(manifest, JSON.stringify(rest, null, 2) + '\n');
  execFileSync('zip', ['-qr', zip, '.'], { cwd: to });
};
const [what, wanted] = process.argv.slice(2), { version } = JSON.parse(read('package.json'));
if (git('status', '--porcelain')) stop('There are changes that are not committed');

if (what === 'make') {
  if (!/^\d+\.\d+\.\d+$/.test(wanted ?? '')) stop('Name the version: node release.mjs make 0.2.0');
  const number = v => v.split('.').reduce((n, p) => n * 1e5 + +p, 0);
  if (version && number(wanted) <= number(version)) stop(`${wanted} is not after ${version}`);
  if (git('branch', '--show-current') !== 'main') stop('A version is made on main');
  if (git('tag', '--list', 'v' + wanted)) stop(`There is a tag v${wanted}`);
  if (!read('CHANGELOG.md').includes(`\n## ${wanted}\n`)) stop(`CHANGELOG.md says nothing about ${wanted}. Write it, and commit it`);
  for (const f of VERSIONED) {
    const text = read(f), next = text.replace(/"version": "[^"]*"/, `"version": "${wanted}"`);
    if (!next.includes(`"version": "${wanted}"`)) stop(`${f} has no version`);
    fs.writeFileSync(at(f), next);
  }
  try {
    run('npm', 'install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund');
    run('node', 'build.mjs'); run('node', 'pack.mjs');
    const check = (...args) => new Promise((ok, no) => execFile('node', args, { cwd: at(), maxBuffer: 1e8 }, (e, out, err) => { console.log(out + err); e ? no(e) : ok(); }));
    const all = ['test', 'test/apps', 'test/npm'].map(d => check('--test', ...fs.globSync(d + '/*.test.ts', { cwd: at() })));
    const wrong = (await Promise.allSettled([check('node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'), ...all])).filter(r => r.status === 'rejected');
    if (wrong.length) throw wrong[0].reason;
  } catch { stop(`Stopped: a check failed. The version ${wanted} is written in the files, and nothing is committed`); }
  run('git', 'commit', '-qam', 'v' + wanted);
  run('git', 'tag', '-a', 'v' + wanted, '-m', 'v' + wanted);
  console.log(`v${wanted} is made. Next: git push origin main v${wanted}`);
} else if (['npm', 'github', 'vscode', 'chrome'].includes(what)) {
  // what is published is what the tag on GitHub has
  const tag = 'v' + version, here = git('rev-parse', 'HEAD');
  if (git('tag', '--points-at', 'HEAD').split('\n').indexOf(tag) < 0) stop(`This is not ${tag}. Go to it first: git switch --detach ${tag}`);
  if (!git('ls-remote', 'origin', `refs/tags/${tag}^{}`).startsWith(here)) stop(`${tag} is not on GitHub. Push it first: git push origin main ${tag}`);
  run('node', 'build.mjs');
  if (what === 'npm') {
    run('node', 'pack.mjs');
    for (const p of PACKAGES) {
      let there = true;
      try { execFileSync('npm', ['view', `@openview/${p}@${version}`, 'version', '--prefer-online'], { stdio: 'pipe' }); }
      catch (e) { if (!String(e.stderr).includes('E404')) stop(String(e.stderr)); there = false; }
      if (there) console.log(`@openview/${p} ${version} is on npm already`);
      else run('npm', 'publish', at('dist/npm', p));
    }
  } else if (what === 'github') {
    run('npm', 'run', 'package', '-w', 'openview-vscode');
    // no version in these names: the address of the newest one stays the same
    const vsix = at('dist/github/openview.vsix'), zip = at('dist/github/openview-chrome.zip');
    chromeZip(zip, true);
    fs.copyFileSync(at('apps/vscode/dist/openview.vsix'), vsix);
    const notes = read('CHANGELOG.md').split(`\n## ${version}\n`)[1].split('\n## ')[0].trim();
    run('gh', 'release', 'create', tag, vsix, zip, '--verify-tag', '--title', tag, '--notes', notes);
  } else if (what === 'vscode') {
    run('npm', 'run', 'package', '-w', 'openview-vscode');
    const vsix = at(`dist/openview-vscode-${version}.vsix`);
    fs.mkdirSync(at('dist'), { recursive: true });
    fs.copyFileSync(at('apps/vscode/dist/openview.vsix'), vsix);
    console.log(`${vsix}\nUpload it at https://marketplace.visualstudio.com/manage`);
  } else {
    const zip = at(`dist/openview-chrome-${version}.zip`);
    chromeZip(zip, false);
    console.log(`${zip}\nUpload it at https://chrome.google.com/webstore/devconsole`);
  }
} else stop('node release.mjs make <version> | npm | github | vscode | chrome');
