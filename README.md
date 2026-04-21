# Note Assistant

An AI-powered markdown editor, built with Tauri, React, and Python.

![Workspace Selection - Choose and manage your writing projects](images/note-agent1.png)

![Editor View - Write markdown with AI assistance](images/note-agent2.png)

## Overview

Note Assistant is a desktop application that combines a polished markdown editing experience with AI agent capabilities. It uses a workspace-based architecture where each folder becomes a managed writing environment with its own AI session state.

The app is built as a native desktop shell (Tauri/Rust) hosting a React frontend, with a separate Python backend that handles AI operations via OpenRouter.

## Features

- **Workspace Management** — Open any local folder as a workspace. Workspaces track metadata in `.note-agent/workspace.json`
- **Markdown Editor** — Split-view editor with live preview, auto-save, word/character count, and undo support
- **AI Agent Chat** — Conversational AI powered by Agno agents with streaming responses and tool call visualization
- **File Operations** — Create, rename, delete, copy, and cut files and folders directly from the app
- **Session Persistence** — AI chat sessions are saved and restored when reopening a workspace
- **Backend Lifecycle** — The Python AI backend starts on-demand when entering a workspace and stops when leaving

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Tauri App (Rust)                       │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                  React Frontend                       │   │
│  │  ┌──────────┐  ┌─────────────┐  ┌──────────────┐   │   │
│  │  │ Workspace │  │   Editor    │  │  AI Chat     │   │   │
│  │  │  Browser  │  │ (Markdown)  │  │   Panel      │   │   │
│  │  └──────────┘  └─────────────┘  └──────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────────┬──────────────────────────────────┘
                           │ IPC (invoke)
┌──────────────────────────▼──────────────────────────────────┐
│              Python Backend (FastAPI + Agno)                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐     │
│  │   FastAPI   │  │    Agno     │  │    SQLite       │     │
│  │   Server    │  │   Agents    │  │   (Storage)     │     │
│  └─────────────┘  └─────────────┘  └─────────────────┘     │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP
                    ┌──────▼──────┐
                    │  OpenRouter  │
                    │     API      │
                    └─────────────┘
```

### Components

| Component | Location | Technology | Purpose |
|-----------|----------|------------|---------|
| Desktop Shell | `note-agent/src-tauri/` | Tauri 2 + Rust | Window management, file system access via Tauri commands |
| Frontend | `note-agent/` | React 19 + TypeScript + Vite | UI, state management, markdown editing |
| AI Backend | `backend/` | Python + FastAPI + Agno | Agent orchestration, OpenRouter API calls |
| Persistence | `backend/` | SQLite | Session history, agent memory |

## Getting Started

### Prerequisites

- **Node.js** 18+
- **Python** 3.11+
- **Rust** (latest stable)
- **pnpm** (`npm install -g pnpm`)
- **uv** (`pip install uv`)

### Frontend Setup

```bash
cd note-agent
pnpm install
```

### Backend Setup

```bash
cd backend
uv sync
```

### Configuration

Create `backend/config.json` from the example:

```powershell
cd backend
Copy-Item config.example.json config.json
```

Edit `config.json`:

```json
{
  "database_path": "data/agno.db",
  "openrouter_api_key": "sk-or-v3-...",
  "openrouter_model": "google/gemma-4-26b-a4b-it:free"
}
```

| Field | Description |
|-------|-------------|
| `database_path` | Local SQLite database file path |
| `openrouter_api_key` | Your OpenRouter API key |
| `openrouter_model` | OpenRouter model ID (e.g., `google/gemma-4-26b-a4b-it:free`) |

### Running the App

**Development mode:**

```bash
cd note-agent
pnpm tauri dev
```

This starts the frontend dev server and Tauri app simultaneously. The Python backend launches automatically when you open a workspace.

**Production build:**

```bash
cd note-agent
pnpm tauri build
```

## Usage

### Creating a Workspace

1. Launch the app and click **+ New Workspace**
2. Select a local folder using the dialog
3. Click **Create Workspace**
4. The folder gains a `.note-agent/workspace.json` metadata file

### Editor

- **New Document** — Create markdown files in the workspace
- **New Folder** — Organize documents
- **Search** — Filter files by name
- **Preview** — Toggle live markdown preview (split view)
- **Auto-save** — Changes save automatically after 700ms of inactivity
- **Ctrl+S** — Manual save shortcut

### AI Assistant

1. Select an **Agent** from the dropdown (agents are defined in the Python backend)
2. Type a message in the chat input and press **Send**
3. The agent responds with streaming text and tool call details
4. Sessions are saved automatically and restored when reopening the workspace

### Context Menu

Right-click any file or folder for operations:

- **Rename** — Change the item name
- **Copy / Cut / Paste** — Move or duplicate items
- **Delete** — Remove item (with confirmation)
- **Reveal in Explorer** — Open containing folder in system file manager

## Tech Stack

| Layer | Technology |
|-------|------------|
| Desktop Shell | Tauri 2, Rust |
| Frontend | React 19, TypeScript, Vite 7 |
| Styling | CSS (Digital Vellum design system) |
| Backend | FastAPI, Uvicorn, Agno |
| AI Framework | Agno (with OpenRouter integration) |
| Database | SQLite |
| AI Provider | OpenRouter |

## Project Structure

```
note-assistant/
├── note-agent/              # Tauri + React frontend
│   ├── src/                 # React components and logic
│   │   ├── App.tsx          # Main application component
│   │   ├── App.css          # Application styles
│   │   └── components/      # UI components (FileTree, ContextMenu, Settings)
│   ├── src-tauri/           # Rust backend (Tauri commands)
│   │   ├── src/main.rs      # Entry point delegating to lib
│   │   └── tauri.conf.json  # Tauri configuration
│   ├── package.json         # Frontend dependencies
│   ├── AGENTS.md            # Development notes
│   └── DESIGN.md            # Design system ("Digital Vellum")
│
├── backend/                  # Python AI backend
│   ├── app/                 # FastAPI application
│   ├── data/                # SQLite database (gitignored)
│   ├── scripts/             # Build scripts (PyInstaller)
│   ├── pyproject.toml       # Python dependencies
│   └── README.md            # Backend-specific documentation
│
└── images/                  # Screenshots for documentation
    ├── note-agent1.png      # Workspace selection view
    └── note-agent2.png     # Editor with AI chat
```

## Design System

The app follows the **"Digital Vellum"** aesthetic — an editorial markdown editor style focused on readability and minimal chrome:

- No 1px borders for sectioning; use background shifts instead
- Tonal layering creates depth without hard shadows
- Inter font for high-legibility body text
- Glassmorphism for floating UI elements (format bars, toolbars)
- Warm neutral palette to reduce eye strain

See `note-agent/DESIGN.md` for the full design specification.
