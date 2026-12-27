/** Each table and its columns. In every row, `file` and `line` say where the value that the row is about was set. For an object
 *  of a chart that is a line of the values of its release; `template_file` is the template that made it. */
export const TABLES = {
  kustomizations: 'cluster, name, namespace, path, source, depends_on (list), target_namespace, rendered, problem, file, line — the Flux Kustomizations that each cluster reaches',
  releases: 'cluster, kustomization, name, namespace, release, chart, version, source, rendered, problem, file, line — the HelmReleases',
  objects: 'cluster, kustomization, release, kind, api_version, name, namespace, file, line, template_file — every object that a cluster gets',
  workloads: 'cluster, kustomization, release, kind, namespace, name, container, image, registry, repository, tag, replicas, ports (list), labels (list of k=v: the labels of the pod, which a Service selects), service_account, file, line, template_file — a row for each container',
  env: 'cluster, kustomization, namespace, workload, container, name, value, from_kind (value, configmap, secret or field), from_name, from_key, file, line, template_file — what each container reads. A value that looks like a secret by its name is “(not read)”',
  secrets: 'cluster, kustomization, namespace, kind (ExternalSecret, SecretStore, ClusterSecretStore or Secret), name, store, vault, target, type, refresh, key, remote, file, line, template_file — names and keys only, never a value',
  services: 'cluster, kustomization, namespace, name, type, ports (list), selector, file, line, template_file — the Services',
  routes: 'cluster, kustomization, namespace, name, kind (HTTPRoute, GRPCRoute or Ingress), hostname, path, gateway, backend, backend_namespace, backend_port, labels (list), file, line, template_file — a row for each hostname, path and backend',
  gateways: 'cluster, kustomization, namespace, name, class, listener, hostname, port, protocol, tls_secret, tls_granted (false when no ReferenceGrant lets the Gateway read a certificate in another namespace), file, line, template_file — a row for each listener',
  policies: 'cluster, kustomization, kind, namespace, name, selector, direction (ingress or egress), peer, ports (list), file, line, template_file — a row for each peer of each rule of a network policy',
  rbac: 'cluster, kustomization, kind, namespace, name, role, subject, rules, file, line, template_file — roles, and who has them',
  accounts: 'cluster, kustomization, namespace, name, client_id, annotations, file, line, template_file — the service accounts',
  dns: 'cluster, kustomization, namespace, name, dns_name, record_type, targets (list), file, line, template_file — the names that external-dns makes',
  manifests: 'kind, api_version, name, namespace, clusters (list: those that read the file, or none), file, line — every manifest in the repository, without the templates of charts',
} as const;
export type KubernetesTable = keyof typeof TABLES;
export type KubernetesOptions = {
  /** for each cluster, the folder in the repository that it starts from */
  clusters: Record<string, string>;
  /** the version of Kubernetes that the charts are built for. Without it, the newest that this Helm knows, 1.37, as `helm template` does */
  version?: string;
};
