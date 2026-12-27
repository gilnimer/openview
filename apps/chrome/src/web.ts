// What the places on the web have in common.

/** A path as a part of an address. */
export const address = (path: string) => path.split('/').map(encodeURIComponent).join('/');
/** Asks one site. */
export const asker = (site: string, always: RequestInit = {}) => (url: string, init: RequestInit = {}) =>
  fetch(url, { ...always, ...init }).catch(() => { throw new Error(`${site} does not answer. Is this computer on the web?`); });
