# The pieces

```
files → reader → view → surface
        └─── the host ───┘
```

| piece | what it does |
|---|---|
| **Reader** | Turns files into rows, and writes changes back to them. |
| **View** | Names its files, asks for rows and draws them. |
| **Host** | Opens a view, and gives it only what it names. |
| **Surface** | Shows a view: a window, a page, a conversation. |

Four decisions keep them simple:

1. **There is one kind of view.** A page or an application is a view that places other views.
2. **The files choose their reader.** A view names files, never the tool that reads them.
3. **A view opens without an application around it.**
4. **The host shows what is missing or old.** It does not leave that to the view.
