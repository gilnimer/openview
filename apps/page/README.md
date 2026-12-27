# Open View on a plain web page

The smallest software that shows open views: a page with the engine inside, and a small server that gives it the files of one folder. Use it as a start for your own software, or to look at a view without an extension.

```sh
npm run build                                                          # in the main folder
node apps/page/serve.mjs examples/records /views/board.view.tsx        # prints an address
```

[`src/page.ts`](src/page.ts) starts the engine, and [`serve.mjs`](serve.mjs) reads the files. The server listens only on this computer, and gives nothing outside the folder. This page has no writer: a view can change nothing here, and says so.
