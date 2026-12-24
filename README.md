# DB Lite

A lightweight, desktop database client for macOS built with **Tauri v2**, **React**, and **Rust (`sqlx`)**.

Designed to feel like a native desktop tool—full-viewport split panes, resizable sidebars, dense data grids, persistent multi-server connections, and zero browser bloat.

### Screenshots

**Light Mode**
![DB Lite — Light Mode](docs/screenshot-light.png)

**Dark Mode**
![DB Lite — Dark Mode](docs/screenshot-dark.png)

## Features

- **Session Manager & Multi-Server Tree**
  - Save, edit, delete, and test connections (**MySQL / MariaDB**, **PostgreSQL**, **SQLite**).
  - Connect to multiple servers simultaneously (`localhost`, staging, production) in the left object browser.
  - Automatic fallback for restricted MySQL users without global `SHOW DATABASES` privilege.
- **Dual Sidebar Filters & Context Menu**
  - Separate filters for **databases** and **tables / views / procedures** (`⌘K`).
  - Right-click context menu for quick actions (*Open Data Grid*, *Inspect Structure*, *SELECT \* in New Query*, *Copy Table Name*, *Truncate*, *Drop*).
- **Table Designer**
  - Add, rename, modify, and drop columns inline (`Name`, `Datatype`, `Allow NULL`, `Key`, `Default`, `Extra` including `AUTO_INCREMENT` and `on update CURRENT_TIMESTAMP`, `Comment`).
  - Live syntax-highlighted `ALTER TABLE` preview before applying changes.
  - Manage **Indexes** (`INDEX`, `UNIQUE`, `PRIMARY`), **Foreign Keys** (`ON UPDATE` / `ON DELETE`), and inspect `CREATE TABLE` DDL.
- **Primary-Key-Safe Data Grid**
  - Browse up to 1,000 rows with `WHERE` filtering and column sorting.
  - Inline cell editing (`UPDATE ... LIMIT 1`), `+ Row` insert, `Delete` row, and `Copy` row as JSON.
  - Automatically switches to read-only mode if a table has no `PRIMARY KEY` to prevent accidental multi-row mutations.
- **SQL Query Editor**
  - Multi-tab SQL editor with custom syntax highlighting, line numbers, and resizable split result grid.
  - Supports **Run Selection** (`F9` / `⌘↵`), multi-statement execution (`;`), **Query History**, SQL formatting, and table/keyword autocomplete (`Ctrl+Space`).
- **Database Management & Utilities**
  - **Create Database**, **Create Table**, **Export `.sql`** dump, and **Import `.sql`** file.
  - Bottom **SQL Log** console with timestamps and execution durations.
  - **Light** (default) and **Dark** theme switcher.

## Tech Stack

- **Frontend:** React 19, Vite, Lucide Icons
- **Desktop Shell & Backend:** Tauri v2, Rust, `sqlx` (MySQL, PostgreSQL, SQLite)

## Prerequisites

- [Node.js](https://nodejs.org/) & [pnpm](https://pnpm.io/)
- [Rust & Cargo](https://rustup.rs/) (`rustup`)
- Xcode Command Line Tools (`xcode-select --install` on macOS)

## Getting Started

1. **Install dependencies:**
   ```bash
   pnpm install
   ```

2. **Run in development mode:**
   ```bash
   pnpm tauri dev
   ```

3. **Build macOS `.app` and `.dmg` installer:**
   ```bash
   pnpm tauri build
   ```
   The generated bundles will be available in `src-tauri/target/release/bundle/`.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Focus sidebar table filter |
| `⌘T` / `Ctrl+T` | Open a new SQL Query tab |
| `⌘↵` or `F9` | Execute selected SQL or full query |
| `Ctrl+Space` | Trigger SQL autocomplete |

## License

MIT
