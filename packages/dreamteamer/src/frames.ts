// One message on a stream: four bytes with its length, then JSON. Chrome talks to programs like this.
export function pack(m: unknown): Buffer {
  const text = Buffer.from(JSON.stringify(m)), size = Buffer.alloc(4);
  size.writeUInt32LE(text.length);
  return Buffer.concat([size, text]);
}
export async function unpack(from: AsyncIterable<Buffer>): Promise<any> {
  let got = Buffer.alloc(0);
  for await (const b of from) {
    got = Buffer.concat([got, b]);
    if (got.length >= 4 && got.length >= 4 + got.readUInt32LE()) return JSON.parse(got.subarray(4, 4 + got.readUInt32LE()).toString());
  }
  throw new Error('the message ended too early');
}
