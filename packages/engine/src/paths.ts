export const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';
/** A path written in a file of `folder`, as a full path. It never goes above `/`. */
export function resolve(folder: string, written: string): string {
  const out: string[] = [];
  for (const part of (written.startsWith('/') ? written : `${folder}/${written}`).split('/')) {
    if (part === '..') out.pop(); else if (part && part !== '.') out.push(part);
  }
  return '/' + out.join('/');
}
