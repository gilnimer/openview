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

Open View asks a person before the first change. The change is made by the dreamteamer of the project itself, so its rules hold. It is refused when the file has another value than the view showed.

```tsx
change.create({ title: 'Buy a tree', owner: 'people/dana' });
```

`create` makes a new record. Open View asks for this apart from changes. Dreamteamer chooses the name of the file from the fields, and fills in what the schema gives. It is refused when there is such a record. The answer has the path of the new `file`. No view can remove a record.

## Chrome

VS Code needs no setup. Chrome starts a command only after a setup. Do this one time, and name the folders that views may change:

```sh
npm install --global @openview/dreamteamer
openview-dreamteamer setup chrome /path/to/project
```

Take the newer version of this package together with a newer extension: `npm install --global @openview/dreamteamer`.

`openview-dreamteamer remove chrome` takes it back. The command runs the dreamteamer that is installed in the project, so name only projects that you trust. It does not work on Windows yet.
