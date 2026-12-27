# @openview/dreamteamer

A writer for [Open View](https://github.com/gilnimer/openview): a view changes the records of a [dreamteamer](https://www.npmjs.com/package/dreamteamer) project.

```tsx
import { dreamteamer } from '@openview/dreamteamer';

writers: { tasks: dreamteamer('../data/tasks') }
```
```tsx
const change = useWriter('tasks');
change.mutate(task.file, { status: { from: 'to-do', to: 'doing' } });
```

Open View asks a person before the first change. The change is made by the dreamteamer of the project itself, so its rules hold. It is refused when the file has another value than the view showed. It changes fields of records that exist; it makes no new record and removes none.

## Chrome

VS Code needs no setup. Chrome starts a command only after a setup. Do this one time, and name the folders that views may change:

```sh
npm install --global @openview/dreamteamer
openview-dreamteamer setup chrome /path/to/project
```

`openview-dreamteamer remove chrome` takes it back. The command runs the dreamteamer that is installed in the project, so name only projects that you trust. It does not work on Windows yet.
