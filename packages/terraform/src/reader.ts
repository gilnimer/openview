// The reader itself, for the software that runs the engine.
import type { Reader } from '@openview/engine';
import { readTerraform, TF_TABLES, type TfTable } from './read.ts';

export const terraform: Reader = {
  name: '@openview/terraform',
  read: {
    async terraform({ files, path, once }, folder: string, table: TfTable) {
      if (!Object.hasOwn(TF_TABLES, table ?? '')) throw new Error(`terraform() has no table ${table}. It has: ${Object.keys(TF_TABLES).join(', ')}`);
      const at = path(folder);
      if (!(await files.list(at))) throw new Error(`There is no folder ${at}`);
      const { tables, gaps } = await once(at, () => readTerraform(files, at));
      return { ...tables[table], gaps };
    },
  },
};
