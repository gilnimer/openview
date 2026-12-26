# The pieces

```
files → reader → view → surface
        └── the engine ──┘
```

| piece | what it does |
|---|---|
| **Reader** | A function that turns files into rows. Some readers can also write changes back. |
| **View** | Imports its readers, names its files, asks for rows and draws them. |
| **Engine** | Opens a view, and gives it only what it names. |
| **Surface** | Shows a view: a window, a page, a conversation. |

Four decisions keep them simple:

1. **There is one kind of view.** A page or an application is a view that places other views.
2. **A view imports its readers.** Nothing is chosen for it. When a reader is missing, the view says so and does not try another one.
3. **A view opens without an application around it.**
4. **The engine shows what is missing or old.** It does not leave that to the view.
