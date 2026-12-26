# @openview/files

A reader for [Open View](https://github.com/gilnimer/openview): the files of a folder, one row for each file.

```tsx
import { files } from '@openview/files';

readers: { pictures: files('../data/pictures') }
```

Each row has `file`, and `name`, its path from that folder. It reads no content: `useFile(file)` from `@openview/react` gives a picture or a video.
