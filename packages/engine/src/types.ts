// What passes between the engine, a reader, a framework and the software around them.

export type Type = 'text' | 'integer' | 'number' | 'yes-no' | 'date' | 'time' | 'json';
/** `list`: each value is a list of `type`. */
export type Column = { name: string; type: Type; list?: boolean };
export type Row = Record<string, unknown>;
/** Something in the files that could not be read. `says` is one sentence for a person. */
export type Gap = { file: string; says: string };
export type Rows = { columns: Column[]; rows: Row[]; gaps: Gap[] };
/** Files that DuckDB turns into rows itself. `duckdb` is its function, `needs` the part of DuckDB that has it, and `given`
 *  what the function takes after the files. */
export type FromDuckDB = { duckdb: string; needs?: string; files: { file: string; bytes: Uint8Array }[]; given?: string[]; options: Record<string, unknown>; gaps: Gap[] };

/** How the software around the engine reads files. Every path starts with `/`; what it stands for is up to the software. */
export type Files = {
  /** the text of a file, or null when there is none */
  read(path: string): Promise<string | null>;
  /** the bytes of a file, or null when there is none */
  bytes(path: string): Promise<Uint8Array | null>;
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
  /** what `make` gives, made once for this `key` until a file changes: for a reader whose tables all come from the same files */
  once<T>(key: string, make: () => Promise<T>): Promise<T>;
  /** a program that the reader starts in a worker, as this software has it */
  program(name: string): Promise<Program>;
};
/** A program for a reader. `worker` is the script of the worker, and `wasm` what the reader sends it first. */
export type Program = { worker: string; wasm: Uint8Array };
/** The programs that a software has, by name. Each one loads only when a reader needs it. */
export type Programs = Record<string, () => Promise<Program>>;
/** A reader: the functions a view may import from the package `name`, and what each one gives. */
export type Reader = { name: string; read: Record<string, (context: ReaderContext, ...args: any[]) => Promise<Rows | FromDuckDB>> };
/** A call of a reader's function, as a view writes it in its `readers`. */
export type ReaderCall = { reader: string; call: string; args: unknown[] };

/** New values for one file: for each field, what the view showed and what it must be. null is an empty field. */
export type Change = Record<string, { from: unknown; to: unknown }>;
/** The fields of a new file. One that is null or not there stays empty. */
export type Fields = Record<string, unknown>;
/** What a writer's function gives. Each call rejects with one sentence for a person when they cannot. */
export type Writes = {
  /** can it write here, now? It changes nothing */
  ready(): Promise<unknown>;
  /** writes the whole change, or nothing. It must refuse when a field is not `from` any more */
  mutate(file: string, change: Change): Promise<unknown>;
  /** makes a new file, and gives its path. The writer chooses the name, and must refuse when there is such a file. A writer
   *  that cannot make files leaves this out */
  create?(fields: Fields): Promise<{ file: string }>;
};
/** A writer: the functions a view may import from the package `name`, and how each one writes. */
export type Writer = { name: string; write: Record<string, (context: Pick<ReaderContext, 'path'>, ...args: any[]) => Writes> };
/** A call of a writer's function, as a view writes it in its `writers`. */
export type WriterCall = { writer: string; call: string; args: unknown[] };

/** How the place looks, so that a view fits in it. A view uses its own value for each one that is not given. */
export type Look = { scheme?: 'light' | 'dark'; text?: string; quiet?: string; back?: string; raised?: string; line?: string; accent?: string; good?: string; warn?: string; bad?: string; font?: string; 'font-fixed'?: string };

/** A way to write drawings. `script` runs in the closed frame and gives the `modules` a view may import. */
export type Framework = { name: string; modules: string[]; jsx: string; script: string };
