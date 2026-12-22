# Task board

A local board for the work you hand to coding agents. Jot down a rough idea, fill in the brief when you know more, then start it as a [T3 Code](https://t3.codes) thread and follow the conversation from the same page.

![The board, with tasks waiting for an answer listed in the sidebar](docs/board.png)

## Run it

You need:

- Node 22 or newer
- T3 Code running on the same machine, with its `t3` command installed

```sh
git clone https://github.com/mezza9/taskboard.git
cd taskboard
npm start
```

It opens at http://localhost:4747. There are no packages to install. The first run creates `config.json`; add your project folders there.

It has only been tested on macOS. Linux should work. Windows is untested.

## Using it

- Press **N** to add a task. A title is enough, and **Enter** saves it.
- **Shift+Enter** opens the full brief: goal, context, what's still missing, and how you'll know it's done.
- New tasks sort themselves. A complete brief goes to Ready, one with an open question goes to Needs info, and the rest go to Ideas.
- **Start thread** sends the brief to an agent. Moving a card never starts one.
- "Waiting on you" lists threads that need an answer, have finished, or stopped early.
- **Cmd+K** (Ctrl+K) searches tasks and actions.

The ring on each card shows the brief: each arc is one part, and it turns solid when that part is filled in.

![Writing a full brief in the add view](docs/add.png)

## Settings

`config.json` is read on every request, so edits apply right away. Git ignores it.

- `projectRoots`: every folder directly inside these shows up as a project.
- `projects`: single folders to add.
- `focusLimit`: how many of today's projects to allow before the picker suggests fewer.
- `models`: the choices in the Model menu. `t3` has no command that lists models, so add new ones here.

Environment variables:

- `PORT`: the port, 4747 by default.
- `TASK_BOARD_DATA`: where tasks are stored, `data/` by default.
- `TASK_BOARD_CONFIG`: another settings file.
- `T3_BIN`: where to find the `t3` command, if the board can't.

## Task files

Each task is one Markdown file in `data/tasks/`, and agents may edit them directly. The board picks up changes within a few seconds.

- `status` is one of `idea`, `info`, `ready`, `running`, `blocked`, `done`.
- `project` is a project's name as the board shows it.
- Keep the `<!-- goal -->`, `<!-- context -->`, `<!-- missing -->` and `<!-- done -->` headings. The text under each one fills that field.
- Don't set `thread`, `link`, `started` or `finished` by hand. The board fills them in.
- Deleted tasks move to `data/trash/`.

`data/` is ignored by Git and is not backed up.

## Safety

The server can start agents, so it only listens on this machine and refuses requests from other websites. Don't expose the port.

## Working on it

`server.js` is the server and `public/` is the page. There is no build step. `npm test` runs the server against a temporary folder and a stand-in `t3`, so it never starts a real thread.

The interface font is [DM Sans](https://github.com/googlefonts/dm-fonts), under the [SIL Open Font License](public/dm-sans-license.txt).
