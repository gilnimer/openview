# @openview/files

A reader for [Open View](https://github.com/gilnimer/openview): the files of a folder, one row for each file.

```tsx
import { files } from '@openview/files';

readers: { pictures: files('../data/pictures') }
```

Each row has `file`, and `name`, its path from that folder. It reads no content: `useFile(file)` from `@openview/react` gives a picture, a video or a sound.

```tsx
const { rows } = useQuery(sql`SELECT file, name FROM pictures ORDER BY name`);
const { url, error } = useFile(rows[0]?.file);
```

The folder is written from the view file, and the folders below it are listed too.

The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/files`.

