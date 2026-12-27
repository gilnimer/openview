// What a view imports. It says which table to read; the engine runs the reader.
import type { KubernetesOptions, KubernetesTable } from './tables.ts';

/** One table of a GitOps repository that Flux applies. Its Kustomize folders and its Helm charts are built here as Flux builds
 *  them, from the files alone: no cluster is asked, and the value of a secret is never read. The folder is written from the view
 *  file. `clusters` names the folder that each cluster starts from: { clusters: { prod: 'flux/prod' } }. The tables:
 *  kustomizations, releases, objects, workloads, env, secrets, services, routes, gateways, policies, rbac, accounts, dns,
 *  manifests. The README has the columns of each. */
export const kubernetes = (folder: string, table: KubernetesTable, options: KubernetesOptions) => ({ reader: '@openview/kubernetes', call: 'kubernetes', args: [folder, table, options] as unknown[] });
