# Phase 1: Project Skeleton (Week 1-2)

## Goal
Set up the foundational project structure — a Tauri v2 app with React + TypeScript frontend, dark-themed dashboard shell, and basic Rust backend with SQLite. The app should launch, display a dark UI, and successfully communicate between frontend and backend via Tauri IPC.

---

## Prerequisites
- **Rust** (latest stable via rustup)
- **Node.js** (v20+ LTS)
- **pnpm** (recommended over npm for speed)
- **System dependencies** for Tauri v2:
  - Windows: Microsoft C++ Build Tools, WebView2 (pre-installed on Win 11)
  - Linux: `webkit2gtk-4.1`, `libappindicator3-dev`, etc.
  - macOS: Xcode Command Line Tools

---

## Step-by-Step Implementation

### 1.1 Initialize Tauri v2 Project

```bash
# From the project root
pnpm create tauri-app football-youth-director --template react-ts
# Or if starting from existing directory:
pnpm create tauri-app . --template react-ts
```

This scaffolds:
- `src/` — React frontend
- `src-tauri/` — Rust backend
- `package.json`, `vite.config.ts`, `tsconfig.json`

### 1.2 Install Frontend Dependencies

```bash
pnpm add zustand
pnpm add -D tailwindcss @tailwindcss/vite postcss autoprefixer
pnpm dlx shadcn@latest init
```

**Tailwind config** (`tailwind.config.js`):
- Enable dark mode: `darkMode: 'class'`
- Set content paths: `["./src/**/*.{ts,tsx}", "./index.html"]`
- Add shadcn/ui color system

**shadcn/ui init options**:
- Style: Default
- Base color: Slate (dark theme)
- CSS variables: Yes

### 1.3 Install Core shadcn/ui Components

```bash
pnpm dlx shadcn@latest add button card sidebar separator scroll-area badge tooltip
```

These provide the foundation for the dashboard layout.

### 1.4 Build the App Shell Layout

**Files to create:**

`src/components/layout/AppLayout.tsx`
- Full-height flex container
- Left sidebar (collapsible, ~250px)
- Main content area with header bar

`src/components/layout/Sidebar.tsx`
- Navigation items with icons:
  - Dashboard (home)
  - Calendar
  - Players
  - Scouting
  - Training
  - Transfers
  - Career
  - Settings
- Club crest / game logo at top
- Collapse toggle

`src/components/layout/Header.tsx`
- Current in-game date (placeholder: "1 July 2024")
- Club name (placeholder: "Unemployed")
- Budget display (placeholder: "Personal: $5,000")
- Notification bell icon
- Settings gear icon

`src/components/dashboard/Dashboard.tsx`
- Placeholder dashboard with card grid:
  - "Inbox" card (empty)
  - "Quick Actions" card
  - "Next Events" card
  - "Academy Overview" card (placeholder stats)

### 1.5 Dark Theme Styling

In `src/index.css` or `src/globals.css`:
```css
:root {
  /* Dark theme as default */
  --background: 222.2 84% 4.9%;
  --foreground: 210 40% 98%;
  /* ... shadcn dark theme variables */
}

body {
  @apply bg-background text-foreground;
  font-family: 'Inter', system-ui, sans-serif;
}
```

- Use Inter font (or similar clean sans-serif)
- Dark backgrounds: slate-900 / slate-950
- Accent colors: emerald or blue for football feel
- Card borders: subtle slate-800

### 1.6 Tauri Backend Setup

**`src-tauri/Cargo.toml`** — Add dependencies:
```toml
[dependencies]
tauri = { version = "2", features = ["devtools"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
rusqlite = { version = "0.31", features = ["bundled"] }
tokio = { version = "1", features = ["full"] }
```

**`src-tauri/src/main.rs`** — Basic setup:
```rust
use tauri::Manager;

mod state;
mod commands;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            // Initialize app state
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::greet,
            commands::get_app_version,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

**`src-tauri/src/commands/mod.rs`** — Scaffold commands:
```rust
#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! Welcome to Football Youth Director.", name)
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}
```

### 1.7 SQLite Database Setup

**`src-tauri/src/db/mod.rs`**:
```rust
use rusqlite::Connection;
use std::path::PathBuf;

pub fn get_db_path(app_data_dir: &PathBuf) -> PathBuf {
    app_data_dir.join("game_saves.db")
}

pub fn init_db(path: &PathBuf) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch("
        CREATE TABLE IF NOT EXISTS saves (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            data BLOB NOT NULL
        );
    ")?;
    Ok(conn)
}
```

### 1.8 Frontend-Backend IPC Test

`src/hooks/useTauri.ts`:
```typescript
import { invoke } from '@tauri-apps/api/core';

export async function greet(name: string): Promise<string> {
  return invoke('greet', { name });
}

export async function getAppVersion(): Promise<string> {
  return invoke('get_app_version');
}
```

Wire up a "version" display in the sidebar footer to verify IPC works.

### 1.9 Verify Build

```bash
pnpm tauri dev    # Development mode with hot reload
pnpm tauri build  # Production build (test once)
```

---

## Deliverables Checklist

- [ ] `pnpm tauri dev` launches the app with no errors
- [ ] Dark-themed dashboard UI renders correctly
- [ ] Sidebar navigation shows all sections (no routing yet, just visual)
- [ ] Header shows placeholder date, club name, budget
- [ ] Dashboard shows placeholder cards
- [ ] IPC works: version number displays in sidebar footer via Tauri command
- [ ] SQLite database initializes on first run (saves table created)
- [ ] Project compiles with `pnpm tauri build` for current platform

---

## Key Files Created

```
src/
  App.tsx                          # Root with AppLayout
  main.tsx                         # React entry
  index.css                        # Tailwind + dark theme
  components/
    layout/
      AppLayout.tsx                # Main layout container
      Sidebar.tsx                  # Navigation sidebar
      Header.tsx                   # Top bar with game info
    dashboard/
      Dashboard.tsx                # Placeholder dashboard
  hooks/
    useTauri.ts                    # Tauri IPC wrappers

src-tauri/
  Cargo.toml                       # Rust dependencies
  src/
    main.rs                        # Tauri app entry
    state.rs                       # App state struct
    commands/
      mod.rs                       # IPC command handlers
    db/
      mod.rs                       # SQLite init + helpers
```
