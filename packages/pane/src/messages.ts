import type { Look, State } from '@openview/engine';

/** A way to send messages to the other side and to hear them. It must let through only messages of the other side. */
export type Port = { send(m: unknown): void; hear(f: (m: any) => void): void };
export type Assets = { worker: string; wasm: Uint8Array; json: Uint8Array };

export type ToPage =
  | { pane: 1; is: 'open'; file: string; values: Record<string, unknown>; look?: Look; assets?: Assets; allowed?: string[] }
  | { pane: 1; is: 'answer'; id: number; value?: unknown; failed?: string }
  | { pane: 1; is: 'changed'; paths: string[] }
  | { pane: 1; is: 'look'; look: Look }
  /** the same view, with other values */
  | { pane: 1; is: 'given'; values: Record<string, unknown> };
export type FromPage =
  | { pane: 1; is: 'ready' }
  | { pane: 1; is: 'read' | 'bytes' | 'list'; id: number; path: string }
  | { pane: 1; is: 'write'; id: number; writer: string; message: unknown }
  | { pane: 1; is: 'allow'; what: string }
  | { pane: 1; is: 'view'; file: string; values: Record<string, unknown> }
  | { pane: 1; is: 'state'; state: State };
