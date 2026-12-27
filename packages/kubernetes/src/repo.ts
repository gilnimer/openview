// The files of a repository in memory, by their path in it, and the paths that they write.

/** A path without `.` and `..`, as far as that is possible: one that leaves the repository still starts with `..`. */
export const join = (...parts: string[]): string => {
  const out: string[] = [];
  for (const p of parts.join('/').split('/')) if (p === '..' && out.length && out[out.length - 1] !== '..') out.pop(); else if (p && p !== '.') out.push(p);
  return out.join('/') || '.';
};
export const dirname = (f: string) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.');
export const basename = (f: string) => f.slice(f.lastIndexOf('/') + 1);

export class Repo {
  /** every file, in the order of a person who opens the folders one by one */
  readonly files: string[];
  private texts: Map<string, string>;
  private folders = new Set(['.']);
  /** `texts` has the files that are text; `others` are there, and are not read here */
  constructor(texts: Map<string, string>, others: string[] = []) {
    this.texts = texts;
    const key = new Map([...texts.keys(), ...others].map(f => [f, f.replaceAll('/', '\0')]));
    this.files = [...key.keys()].sort((a, b) => (key.get(a)! < key.get(b)! ? -1 : 1));
    for (const f of this.files) for (let d = dirname(f); !this.folders.has(d); d = dirname(d)) this.folders.add(d);
  }
  isFolder(p: string) { return this.folders.has(p); }
  has(p: string) { return this.folders.has(p) || this.texts.has(p); }
  read(f: string): string { const t = this.texts.get(f); if (t == null) throw new Error(`there is no text file ${f}`); return t; }
  /** the files below a folder, by their path in the repository */
  under(dir: string) { return dir === '.' ? this.files : this.files.filter(f => f.startsWith(dir + '/')); }
  yaml(dir: string) { return this.under(dir).filter(f => /\.ya?ml$/.test(f) && this.texts.has(f)); }
  /** the kustomization file of a folder */
  kustomization(dir: string) { return ['kustomization.yaml', 'kustomization.yml', 'Kustomization'].map(f => join(dir, f)).find(f => this.texts.has(f)) ?? null; }
}
