// The files in a .tar.gz, as git makes it: each one is a heading of 512 bytes, then its bytes, filled up to 512.
export async function unpack(packed: BodyInit): Promise<Map<string, Uint8Array>> {
  const all = new Uint8Array(await new Response(new Response(packed).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const text = (from: number, length: number) => new TextDecoder().decode(all.subarray(from, from + length)).replace(/\0[^]*$/, '');
  const out = new Map<string, Uint8Array>();
  let long: string | undefined;
  for (let at = 0; at + 512 <= all.length && all[at];) {
    const size = parseInt(text(at + 124, 12), 8), kind = text(at + 156, 1), from = at + 512, folder = text(at + 345, 155);
    // a name that does not fit in the heading stands before it, in an entry of its own: "<length> path=<name>"
    if (kind === 'x') long = /^\d+ path=(.*)$/m.exec(text(from, size))?.[1];
    else {
      const name = long ?? (folder && folder + '/') + text(at, 100);
      if (kind === '0') out.set(name.slice(name.indexOf('/') + 1), all.subarray(from, from + size));   // all is in one folder, with the name of the repository
      long = undefined;
    }
    at = from + Math.ceil(size / 512) * 512;
  }
  return out;
}
