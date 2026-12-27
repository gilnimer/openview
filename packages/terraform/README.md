# @openview/terraform

A reader for [Open View](https://github.com/gilnimer/openview): a Terraform folder as tables.

```tsx
import { terraform } from '@openview/terraform';

readers: { resources: terraform('../infra', 'resources'), links: terraform('../infra', 'links') }
```

It reads the `.tf` and `.tfvars` files as they are written. Nothing is planned or applied, and no cloud is asked. Each `.tfvars` file is an `env`. A value that only the cloud decides is empty. A value that looks like a secret by its name is never read. The code of a module is read when `terraform init` has downloaded it; when it is not there, the engine says so.

| table | columns |
|---|---|
| `resources` | env, address (an instance of a count or for_each has its key: x["a"] or x[0]), block (the address without the key), key, module, mode (managed or data), type, name, origin (own or downloaded), instances (null: count or for_each not known statically), count_expr, provider, subscription, file, line |
| `attributes` | env, address (of the instance), attr (dotted, nested blocks included), expr, value (null when not known statically or secret), known, secret, file, line |
| `references` | from, attr, to, to_kind (variable or local or module or resource or data), file, line |
| `links` | from, to, to_kind (resource or data or variable), attr, file, line |
| `modules` | env, address, name, parent, source, ref, kind (local or git or registry), dir, origin (own or downloaded or missing), instances, file, line |
| `inputs` | env, module, name, expr, value, known, file, line |
| `variables` | module, name, type, default, description, file, line |
| `values` | env, name, value, file, line |
| `outputs` | module, name, expr, file, line |
| `providers` | env, module, address, name, alias, subscription, source, version, file, line |
| `settings` | block (terraform or cloud or backend), key, value, file, line |
| `locals` | env, module, name, expr, value, known, file, line |
| `ids` | env, id, kind (subscription or resource_group or resource), subscription, resource_group, type (e.g. virtualNetworks/subnets), name, parent, seen_in, attr, file, line |

The folder is written from the view file. The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/terraform`.
