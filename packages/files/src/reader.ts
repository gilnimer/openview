// The reader itself, for the software that runs the engine.
import type { Reader } from '../../engine/src/types.ts';

export const files: Reader = {
  name: '@openview/files',
  read: {
    async files({ files, path }, folder: string) {
      const at = path(folder), all = await files.list(at);
      if (!all) throw new Error(`There is no folder ${at}`);
      return { columns: [{ name: 'file', type: 'text' }, { name: 'name', type: 'text' }], rows: all.sort().map(file => ({ file, name: file.slice(at.length + 1) })), gaps: [] };
    },
  },
};
