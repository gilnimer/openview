// The folders that a person let views read. A view may read such a folder only when the view itself is in it.
const get = async (): Promise<string[]> => (await chrome.storage.local.get({ folders: [] as string[] })).folders as string[];
export const allowed = get;
/** The folder for a view. It takes the place of the others that hold this view. */
export const allow = async (file: string, folder: string) => chrome.storage.local.set({ folders: [...(await get()).filter(f => !file.startsWith(f + '/')), folder].sort() });
export const forbid = async (folder: string) => chrome.storage.local.set({ folders: (await get()).filter(f => f !== folder) });
/** the widest allowed folder that holds the view, or null */
export const folderFor = async (file: string) => (await get()).filter(f => file.startsWith(f + '/')).sort((a, b) => a.length - b.length)[0] ?? null;

// What a person let views change, as the engine names it: the view, and what it can write to.
export const writes = async (): Promise<string[]> => (await chrome.storage.local.get({ writes: [] as string[] })).writes as string[];
export const allowWrite = async (what: string) => chrome.storage.local.set({ writes: [...new Set([...await writes(), what])] });
export const forbidWrite = async (what: string) => chrome.storage.local.set({ writes: (await writes()).filter(w => w !== what) });
