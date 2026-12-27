# The pieces

```
files → reader → view → surface
  └──── writer ←──┘
```

| piece | what it does |
|---|---|
| **Reader** | A function that turns files into rows. |
| **Writer** | Takes a change or a new record from a view. It writes all of it to the files, or refuses and says why. |
| **View** | Imports its readers and writers, names its files, asks for rows and draws them. |
| **Engine** | Opens a view, and gives it only what it names. It asks a person before a view changes files for the first time, and before it makes its first new one. |
| **Surface** | Shows a view: a window, a page, a conversation. |

Five decisions keep them simple:

1. **There is one kind of view.** A page or an application is a view that places other views.
2. **A view imports its readers and writers.** Nothing is chosen for it. When a reader is missing, the view says so and does not try another one. When a writer is missing, the view still draws, and it says why it cannot change anything.
3. **A view opens without an application around it.**
4. **The engine shows what is missing or old.** It does not leave that to the view.
5. **A change goes to the files, never to the drawing.** It names the value that the view showed, so an old view cannot write over a newer value. The view draws again because the files changed.
