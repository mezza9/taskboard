# Task board

A local board for the work you hand to coding agents. Jot down a rough idea, fill in the brief when you know more, then start it as a [T3 Code](https://t3.codes) thread and follow the conversation from the same page.

![The board, with tasks waiting for an answer listed in the sidebar](docs/board.png)

## Install

### 1. Get what it needs

- [Node.js](https://nodejs.org) 22 or newer, and [Git](https://git-scm.com).
- [T3 Code](https://t3.codes/download), open or running in the background, with at least one agent signed in, such as Claude Code or Codex.
- The `t3` command, which the board uses to start and read threads. If you don't have it, follow [T3 Code's install steps](https://github.com/pingdotgg/t3code#install).

Check that the first and last are ready:

```sh
node --version   # v22 or newer
t3 --version
```

The board is mostly used on macOS. It also supports Windows, and Linux should work.

### 2. Download and start the board

```sh
git clone https://github.com/mezza9/taskboard.git
cd taskboard
npm start
```

The board opens at http://localhost:4747. There are no packages to install, so you can skip `npm install`. Keep the terminal open while you use it, and press **Ctrl+C** to stop.

### 3. Add your projects

The first start creates `config.json` in the `taskboard` folder. Point it at your code:

```json
"projectRoots": ["~/code"],
"projects": ["~/notes"],
```

Every folder directly inside a `projectRoots` folder shows up as a project. Use `projects` for single folders. On Windows, write paths with forward slashes, such as `"C:/Users/me/code"`. Save the file, and the board picks it up within a few seconds.

### Update

```sh
git pull
npm start
```

Stop the board before you update. Your tasks and `config.json` are left alone. [CHANGELOG.md](CHANGELOG.md) lists what changed.

The sidebar tells you when a new version is out. To get an email as well, choose **Watch → Custom → Releases** on GitHub.

### If something goes wrong

- **"The t3 command wasn't found on this machine"**: install the `t3` command, or set `T3_BIN` to its full path. On Windows that is usually `%USERPROFILE%\.t3\bin\t3.cmd`.
- **"Couldn't read the thread"** on a card: check that T3 Code is running. The card recovers by itself.
- **"Port 4747 is already in use"**: the board may already be running. To use another port, run `PORT=4800 npm start`. In PowerShell, run `$env:PORT=4800; npm start`.
- **No projects to choose from**: check the folder paths in `config.json`.

## Using it

- Press **N** to add a task. A title is enough, and **Enter** saves it.
- **Shift+Enter** opens the full brief: goal, context, what's still missing, and how you'll know it's done.
- Leave the title empty and the first sentence of the goal is used.
- Drag a card or a sidebar task onto a project in the sidebar to move it there.
- Project lists start with the ones you use most, judged by recent T3 Code threads and tasks. Search to find any other.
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
- `checkForUpdates`: once a day, the board asks GitHub for the latest version number. It sends nothing about you or your tasks. Set it to `false` to turn this off.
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

Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" for anything a user would notice.

To release, move those lines under a new version, set the same version in `package.json`, then publish a GitHub release tagged like `v0.2.0`. Boards look for that tag.

## License

[MIT](LICENSE). The interface font, [DM Sans](https://github.com/googlefonts/dm-fonts), has its own license: the [SIL Open Font License](public/dm-sans-license.txt).
