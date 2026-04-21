# Note Assistant Backend

Local client-server backend built with FastAPI, Agno, and AgentOS.

## Features
- FastAPI app served by AgentOS
- Agno agent configured for OpenRouter model usage
- SQLite database for local persistence
- Strict JSON configuration loaded at startup
- Binary build support using PyInstaller (`onedir`)
- Runtime `--config` flag to choose config file path

## Requirements
- Python 3.11+
- `uv` installed

## Configuration
Before running the app, create a `config.json` file from the template:

```powershell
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

Config fields:
- `database_path`: local SQLite database file path
- `openrouter_api_key`: OpenRouter API key
- `openrouter_model`: OpenRouter model id

The app fails fast if `config.json` is missing or invalid.

## Install dependencies

```powershell
uv sync
```

## Run in development

```powershell
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Docs available at:
- `http://127.0.0.1:8000/docs`

## CLI mode (`--config` support)

Run with explicit config path:

```powershell
uv run python -m app --config config.json --host 127.0.0.1 --port 8000
```

Arguments:
- `--config`: path to config file (default: `config.json`)
- `--host`: bind host (default: `0.0.0.0`)
- `--port`: bind port (default: `8000`)

## Build binary (PyInstaller)

Build command:

```powershell
uv run python scripts/build.py
```

Output:
- `dist/note-assistant-backend/note-assistant-backend.exe`
- `dist/note-assistant-backend/config.example.json`

Prepare runtime config in dist folder:

```powershell
Copy-Item dist/note-assistant-backend/config.example.json dist/note-assistant-backend/config.json
```

Run executable:

```powershell
dist/note-assistant-backend/note-assistant-backend.exe --config dist/note-assistant-backend/config.json --host 127.0.0.1 --port 8000
```

Build options:
- Default build runs PyInstaller with `--clean`
- Skip clean build:

```powershell
uv run python scripts/build.py --no-clean
```

## Notes
- `config.json` is gitignored because it contains secrets.
- `data/` is gitignored for local SQLite files.
- The binary is built in `onedir` mode for easier local distribution and debugging.
