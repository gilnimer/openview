// A small GitOps repository that nobody has: two services, one from a folder and one from a chart.
const flux = (name: string, path: string) => `apiVersion: kustomize.toolkit.fluxcd.io/v1\nkind: Kustomization\nmetadata:\n  name: ${name}\n  namespace: flux-system\nspec:\n  path: ./${path}\n  sourceRef:\n    kind: GitRepository\n    name: here\n`;
const release = (name: string, chart: string, source = 'here') => `apiVersion: helm.toolkit.fluxcd.io/v2\nkind: HelmRelease\nmetadata:\n  name: ${name}\n  namespace: shop\nspec:\n  chart:\n    spec:\n      chart: ./${chart}\n      sourceRef:\n        kind: GitRepository\n        name: ${source}\n  values:\n    replicas: 1\n    host: null\n    env:\n      COLOUR: green\n`;
export const GITOPS: Record<string, string> = {
  'clusters/prod/source.yaml': 'apiVersion: source.toolkit.fluxcd.io/v1\nkind: GitRepository\nmetadata:\n  name: here\n  namespace: flux-system\n',
  'clusters/prod/shop.yaml': flux('shop', 'apps/prod'),
  'apps/base/web.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 1\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers:\n        - name: web\n          image: registry.example.com/web:1\n          env:\n            - name: DB_PASSWORD\n              value: hunter2\n',
  'apps/base/kustomization.yaml': 'resources:\n  - web.yaml\n  - api.yaml\n  - far.yaml\n  - key.yaml\n',
  'apps/base/api.yaml': release('api', 'charts/api'),
  'apps/base/far.yaml': release('far', 'charts/far', 'elsewhere'),
  'apps/base/key.yaml': 'apiVersion: v1\nkind: Secret\nmetadata:\n  name: key\nstringData:\n  pin: hunter3\n',
  'apps/prod/kustomization.yaml': 'namespace: shop\nresources:\n  - ../base\npatches:\n  - path: replicas.yaml\n  - target:\n      kind: HelmRelease\n      name: api\n    patch: |\n      - op: replace\n        path: /spec/values/replicas\n        value: 3\n',
  'apps/prod/replicas.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 2\n',
  'charts/api/Chart.yaml': 'apiVersion: v2\nname: api\nversion: 0.1.0\ndependencies:\n  - name: common\n    version: 0.1.0\n    repository: file://../common\n',
  'charts/api/values.yaml': 'replicas: 9\nhost: old.example.com\nimage: registry.example.com/api:7\nenv: {}\n',
  'charts/api/templates/all.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: {{ include "common.name" . }}\nspec:\n  replicas: {{ .Values.replicas }}\n  template:\n    spec:\n      containers:\n        - name: api\n          image: {{ .Values.image }}\n          env:\n            {{- range $k, $v := .Values.env }}\n            - name: {{ $k }}\n              value: {{ $v }}\n            {{- end }}\n            - name: HOST\n              value: {{ .Values.host | default "none" }}\n            - name: VERSION\n              value: {{ .Capabilities.KubeVersion.Minor | quote }}\n',
  'charts/common/Chart.yaml': 'apiVersion: v2\nname: common\nversion: 0.1.0\ntype: library\n',
  'charts/common/templates/_name.tpl': '{{- define "common.name" -}}{{ .Release.Name }}-{{ .Chart.Name }}{{- end -}}\n',
};
