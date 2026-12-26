// What a view was given, as the part of an address after the #: file=/data/tasks/a.task.md&page=2. A person can read it,
// copy it and change it. Text stands there as it is. Any other value is JSON, and its name ends with a colon: count:=12.
export function toAddress(values: Record<string, unknown>): string {
  const write = (s: string) => encodeURIComponent(s).replace(/%(2F|3A|40|2C|20)/g, m => ({ '%2F': '/', '%3A': ':', '%40': '@', '%2C': ',', '%20': '+' })[m]!);
  return Object.entries(values).filter(([, v]) => v !== undefined).map(([k, v]) => `${encodeURIComponent(k)}${typeof v === 'string' ? '' : ':'}=${write(typeof v === 'string' ? v : JSON.stringify(v))}`).join('&');
}
export function fromAddress(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {}, read = (s: string) => decodeURIComponent(s.replace(/\+/g, '%20'));
  for (const part of text.replace(/^#/, '').split('&').filter(Boolean)) {
    const at = part.indexOf('='), name = part.slice(0, at), json = name.endsWith(':');
    try {
      if (at < 1) throw new Error('no name');
      out[decodeURIComponent(json ? name.slice(0, -1) : name)] = json ? JSON.parse(read(part.slice(at + 1))) : read(part.slice(at + 1));
    } catch { throw new Error(`The address has a part that cannot be read: ${part}. A part is name=text, or name:=JSON`); }
  }
  return out;
}
