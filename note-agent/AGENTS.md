# Agent Notes

## Dev Commands

- `pnpm dev` - Start Vite dev server (port 1420)
- `pnpm build` - TypeScript compile + Vite build (frontend)
- `pnpm tauri dev` - Full Tauri app (runs both frontend and Rust dev)
- `pnpm tauri build` - Production build

## Architecture

- **Frontend**: React 19 + TypeScript + Vite, served on port 1420
- **Backend**: Tauri/Rust app in `src-tauri/`, lib name `note_agent_lib` (Windows quirk: see Cargo.toml issue #8519)
- **AI Backend**: Separate Go binary (`note-assistant-backend.exe`) started on-demand on `127.0.0.1:8000`
- **Package manager**: pnpm (not npm or yarn)

## Build Order

Tauri build config specifies `beforeBuildCommand: "pnpm build"` - run `pnpm build` before `pnpm tauri build`.

## Key Paths

- **Workspace metadata**: stored at `<workspace>/.note-agent/workspace.json` inside each workspace folder
- **App data** (settings, workspaces registry): Tauri app data dir (`tauri.conf.json` → `identifier: com.usuario.note-agent`)
- **Bundled backend**: `src-tauri/resources/note-assistant-backend.exe` copied to app local data on first run
- **Generated schemas**: `src-tauri/gen/schemas/` (do not edit manually)

## Design System

See `DESIGN.md` for the "Digital Vellum" editorial markdown aesthetic. Key rules:
- No 1px borders for sectioning - use background shifts instead
- No black (`#000000`) - use `on_surface` (`#2d3435`)
- No hard drop shadows
- Glassmorphism for floating format bars

## Rust Side Notes

- `src-tauri/src/main.rs` just delegates to `note_agent_lib::run()`
- Serde `rename_all = "camelCase"` is used throughout - match the convention when adding fields
- Encoding handling: UTF-8, UTF-16 LE/BE (with BOM), Windows-1252 fallback in document reading