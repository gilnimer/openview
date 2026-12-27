# @openview/kubernetes

A reader for [Open View](https://github.com/gilnimer/openview): a GitOps repository that Flux applies, as tables of what each cluster gets.

```tsx
import { kubernetes } from '@openview/kubernetes';

readers: {
  workloads: kubernetes('../gitops', 'workloads', { clusters: { dev: 'clusters/dev', prod: 'clusters/prod' } }),
}
```

`clusters` names the folder that each cluster starts from. The reader follows the Flux Kustomizations from there, builds each folder with Kustomize, and builds each chart that is in the repository with Helm. Both run inside the page, from the files alone. No program starts, no cluster is asked, and you install nothing.

What it cannot build, the engine names: a chart from another repository, a folder with a mistake, a manifest that is not YAML. The value of a secret is never read.

Charts are built for Kubernetes 1.37. Name the version of your clusters when it matters: `{ clusters: …, version: '1.33' }`.

| table | columns |
|---|---|
| `kustomizations` | cluster, name, namespace, path, source, depends_on (list), target_namespace, rendered, problem, file, line — the Flux Kustomizations that each cluster reaches |
| `releases` | cluster, kustomization, name, namespace, release, chart, version, source, rendered, problem, file, line — the HelmReleases |
| `objects` | cluster, kustomization, release, kind, api_version, name, namespace, file, line, template_file — every object that a cluster gets |
| `workloads` | cluster, kustomization, release, kind, namespace, name, container, image, registry, repository, tag, replicas, ports (list), labels (list of k=v: the labels of the pod, which a Service selects), service_account, file, line, template_file — a row for each container |
| `env` | cluster, kustomization, namespace, workload, container, name, value, from_kind (value, configmap, secret or field), from_name, from_key, file, line, template_file — what each container reads. A value that looks like a secret by its name is “(not read)” |
| `secrets` | cluster, kustomization, namespace, kind (ExternalSecret, SecretStore, ClusterSecretStore or Secret), name, store, vault, target, type, refresh, key, remote, file, line, template_file — names and keys only, never a value |
| `services` | cluster, kustomization, namespace, name, type, ports (list), selector, file, line, template_file — the Services |
| `routes` | cluster, kustomization, namespace, name, kind (HTTPRoute, GRPCRoute or Ingress), hostname, path, gateway, backend, backend_namespace, backend_port, labels (list), file, line, template_file — a row for each hostname, path and backend |
| `gateways` | cluster, kustomization, namespace, name, class, listener, hostname, port, protocol, tls_secret, tls_granted (false when no ReferenceGrant lets the Gateway read a certificate in another namespace), file, line, template_file — a row for each listener |
| `policies` | cluster, kustomization, kind, namespace, name, selector, direction (ingress or egress), peer, ports (list), file, line, template_file — a row for each peer of each rule of a network policy |
| `rbac` | cluster, kustomization, kind, namespace, name, role, subject, rules, file, line, template_file — roles, and who has them |
| `accounts` | cluster, kustomization, namespace, name, client_id, annotations, file, line, template_file — the service accounts |
| `dns` | cluster, kustomization, namespace, name, dns_name, record_type, targets (list), file, line, template_file — the names that external-dns makes |
| `manifests` | kind, api_version, name, namespace, clusters (list: those that read the file, or none), file, line — every manifest in the repository, without the templates of charts |

`file` and `line` say where a value was set. For an object of a chart, that is the line in the values of its release, and `template_file` is the template.

It does not read a `.helmignore` file, and it does not load a base or a chart from the web.

The folder is written from the view file. The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/kubernetes`.

## For software that shows views

Give the engine the two files of this package, `kubernetes.js` and `kubernetes.wasm.gz` (15 MB). They load only when a view uses this reader:

```ts
programs: { kubernetes: async () => ({ worker, wasm }) }   // the first as text, the second as bytes
```

To build them again, see [render/build.sh](render/build.sh).
