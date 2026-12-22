# Changelog

Changes a user would notice, newest first. The layout follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org).

## Unreleased

### Added

- Drag a task onto a project in the sidebar to move it there, or onto "Drop here for another project" to search for one.
- Project lists start with the projects you use most, and can be searched.
- A line in the sidebar when a new version is out. Set `checkForUpdates` to `false` in `config.json` to turn it off.
- A task without a title is named after its goal.

### Fixed

- Starting and reading threads on Windows, where T3 Code installs `t3.cmd` ([#1](https://github.com/mezza9/taskboard/issues/1)).
- "Add task" did nothing when the title was empty. It now says what's needed.
- A running task lost its thread's status after moving to another project.

## 0.1.0 - 2026-12-22

First public version.

### Added

- A board with six columns: Ideas, Needs info, Ready, Running, Blocked and Done. Columns fold away when there isn't room.
- An add view that starts with a title and expands into a full brief. New tasks go to the column that fits their brief.
- Starting a task as a T3 Code thread, with a choice of model and effort.
- The agent's conversation on the task page, with replies sent from the board.
- "Waiting on you", a list of threads that need an answer, have finished or stopped early.
- A picker for the few projects you're working on today.
- Search and actions with Cmd+K or Ctrl+K.
- Light and dark themes.
- Tasks stored as Markdown files that agents can edit.
