# @openview/code

A reader for [Open View](https://github.com/gilnimer/openview): the TypeScript and JavaScript of a folder as tables.

```tsx
import { code } from '@openview/code';

readers: { routes: code('../src', 'routes') }
```

The first argument is one folder, or a list of folders. The reader reads the text of each file. Nothing runs, and types are not checked. `node_modules`, `dist`, `build`, `out` and `coverage` are left out.

| table | columns |
|---|---|
| `files` | file, lines, test — each file with code; `test` is true for a test by its name or its folder |
| `routes` | file, line, method, path — the HTTP routes: a call such as router.get('/x', …), and a key such as 'GET /x' |
| `urls` | file, line, url, host — the addresses that are written in the code, without a user, a password and what follows a ? |

A route that a framework makes in another way, such as from the name of a file, is not found.

The folder is written from the view file. The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/code`.
