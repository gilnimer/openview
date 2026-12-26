# The pieces

The [manifesto](README.md) says what an open view is. This page says what it is made of. It names no tool: if a line here needs one to be true, the line is wrong.

## How they fit

```
files → reader → rows → view → form → surface
        └────────── the host ─────────┘
```

A piece knows what is below it, never what is around it. That is why each one can change alone.

| piece | its one job | what it never knows |
|---|---|---|
| **Rows** | carry facts from files to a drawing | what read them, or what will draw them |
| **Reader** | turns files into rows, and writes changes back | which view asks, or why |
| **View** | asks a question and draws the answer | what is around it |
| **Form** | draws rows | where the rows came from |
| **Host** | opens a view and keeps the promises | what the view is about |
| **Surface** | gives a view a place | what the view shows |

Only five things pass between them:

| thing | goes | says |
|---|---|---|
| a **question** | from a view, down to the files | what do the files say about this? |
| **rows** | from the files, up to a form | this is what they say |
| a **change** | from a form, down to a file | this fact is now different |
| an **address** | from a view, out to a surface | open this |
| a **place** | from a surface, in to a view | this is the room you have |

## Rows

A row is a list of named values. Each value is one of four kinds, and the view always lets you tell which:

- A **fact** stands in a file. It leads back to its place there.
- A **result** is worked out from facts, such as a count or a sum. It leads back to its facts: the question is asked again without the sum. When that is not possible, it leads back to the files, and says so.
- A **judgement** is a rule of the view, such as "late" or "at risk". It leads back to the rule and to the facts.
- A **missing** value is not in the files. It is never shown as zero or as empty text.

What the values mean travels with them: names, types, the choices a value can have, and links to other rows. A link carries the title of the row it leads to.

Rows are data. A text in a row is never an instruction, to a host or to an agent.

## Reader

A reader knows what one kind of file means.

- **The files choose their reader,** by what they are or by a note beside them. A view names files, never a reader.
- **There is always a plain reader.** It opens common files with no setup. When a special reader is not there, the plain one opens the files, and the view says what meaning is missing.
- **The same files give the same rows.** A reader looks at nothing else: no network, no clock.
- **A reader says what it could not read.**
- **A reader guards the files.** It checks each change against their rules. It writes the change, or it refuses and says why.
- **No rules, no changes.** The plain reader only reads.

The note beside a folder can also say that the files are a copy: where they came from, and when the copy was made.

A note can name only a reader that the host already has. It never installs one.

## View

A view is one file. It has three parts: what it needs, what it asks, and what it draws.

**What it needs** can be read without running the view:

- the files it reads, named from where the view stands;
- the files it may change;
- the values it takes, such as a period or one row of a folder;
- the day and the person, when the answer depends on them.

**There is only one kind of view.** A page is a view that places other views. An application is a view that places pages. Each can be opened by itself.

**A view with its values has an address.** A filter, a tab or a chosen row is a value, so what a person sees can be opened again. A value has a default. When there can be no default, the view opens with the choice to make.

**A view says what to open, never how or where.** It can open a row, a file, another view or a web page.

**What a view takes says what it can draw.** A view that takes one row of a folder is the page of that row. So no list of pages is necessary. To open a row, the most exact view is used: a view for that folder, then a view for any row, then the plain file. An outer view can choose another one for what it holds.

**A view changes only what has an origin.** A fact can be changed, because it stands in a file. A result or a judgement cannot. A change says what the value was before. When the file no longer says that, the change is refused. A new row goes to a folder that the view names.

## Form

A form is a part that draws: a board, a chart, a list.

- **It takes rows,** and says which values it needs.
- **It draws every row it gets, or says how many it did not draw.**
- **It keeps four states apart:** waiting, empty, missing and failed.
- **It gives back what the person did,** such as "this row was chosen". The view decides what that means.
- **It takes its look from the place,** never from the name of the place.
- **It says what it is for, in its own file.** A person or an agent looks for a form before making one. A new need is an option on a form that exists.
- **It belongs to the people who use it.** They copy it, own it and change it.

## Host

The host is the only piece that must be trusted. It must be small, and one command must start it.

- **It reads what a view needs before it runs the view,** and gives it nothing more.
- **It runs the view closed.** The five things above are the only way in or out.
- **It uses the rights of the person who opens the view.** To name a file is not a permission. The person sets the folders that the host may read.
- **It tells the truth itself.** The host shows what could not be read, how old a copy is, and what the view asked. The view cannot hide these. So an honest view does not depend on an honest author.
- **It gives each view in two forms from the same rows:** a drawing for a person, and a reading for an agent.
- **It asks again when a file changes.**
- **It can open a view with nobody there, and check these promises.**

## Surface

A surface is a place where a view is seen: a window, a tab, a page, a conversation. An agent that takes the reading is a surface too.

- **It says what the place is like, never which place it is:** the size, the colours, the language, and what it already shows, such as the title.
- **It decides how an address opens:** here, beside or in a new window.
- **It opens a web page only when the address is a fact in a file.** A view that can build an address can use it to send data out.

## Not a view: a snapshot

A view is live. To give what it shows to a person who does not have the files, the host makes a **snapshot**: the answer at one moment. It always shows its date and its origin. It cannot be changed, and it does not call itself a view.

## Profiles

To run, the pieces need choices: the language of the questions, how a drawing is written, which readers there are, and which surfaces. A set of these choices is a **profile**. Two hosts with the same profile open the same views.

A profile adds detail. It cannot change a line of the manifesto.

## The test

A system is an open view system when all of these are true:

1. Take away everything around a view except a host. It still opens.
2. Open it in another place. It says the same thing.
3. Change the reader for one that gives the same rows. No view changes.
4. Change a form for another. No question changes.
5. Take away a file. The view still opens, and says what is missing.
6. Give the view to an author you do not trust. It still reaches only what it names.
