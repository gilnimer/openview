export const TABLES = {
  files: 'file, lines, test — each file with code; `test` is true for a test by its name or its folder',
  routes: "file, line, method, path — the HTTP routes: a call such as router.get('/x', …), and a key such as 'GET /x'",
  urls: 'file, line, url, host — the addresses that are written in the code, without a user, a password and what follows a ?',
} as const;
export type CodeTable = keyof typeof TABLES;
