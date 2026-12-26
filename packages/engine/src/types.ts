// What passes between the engine, a reader, a framework and the software around them.

export type Type = 'text' | 'integer' | 'number' | 'yes-no' | 'date' | 'time' | 'json';
/** `list`: each value is a list of `type`. */
export type Column = { name: string; type: Type; list?: boolean };
export type Row = Record<string, unknown>;
/** Something in the files that could not be read. `says` is one sentence for a person. */
export type Gap = { file: string; says: string };
export type Rows = { columns: Column[]; rows: Row[]; gaps: Gap[] };

/** How the software around the engine reads files. Every path starts with `/`; what it stands for is up to the software. */
export type Files = {
  /** the text of a file, or null when there is none */
  read(path: string): Promise<string | null>;
  /** every file in a folder and in the folders below it, or null when there is no such folder. Names that start with a
   *  dot, and node_modules, are left out */
  list(folder: string): Promise<string[] | null>;
  /** calls back with the files that changed; returns how to stop */
  watch?(changed: (paths: string[]) => void): () => void;
};

/** What a reader's function gets before its own arguments. */
export type ReaderContext = {
  files: Files;
  /** a path as the view wrote it, from the folder of the view file, as a full path */
  path(written: string): string;
};
/** A reader: the functions a view may import from the package `name`, and what each one gives. */
export type Reader = { name: string; read: Record<string, (context: ReaderContext, ...args: any[]) => Promise<Rows>> };
/** A call of a reader's function, as a view writes it in its sources. */
export type Source = { reader: string; call: string; args: unknown[] };

/** How the place looks, so that a view fits in it. A view uses its own value for each one that is not given. */
export type Look = { scheme?: 'light' | 'dark'; text?: string; quiet?: string; back?: string; raised?: string; line?: string; accent?: string; good?: string; warn?: string; bad?: string; font?: string; 'font-fixed'?: string };

/** A way to write drawings. `script` runs in the closed frame and gives the `modules` a view may import. */
export type Framework = { name: string; modules: string[]; jsx: string; script: string };
