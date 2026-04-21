import json
import sys
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError


class AppConfig(BaseModel):
    openrouter_api_key: str = Field(..., description="OpenRouter API key")
    openrouter_model: str = Field(..., description="OpenRouter model identifier")
    agent_prompt: str = Field(..., description="Prompt template for the agent")

    database_path: str = Field(default="database.sqlite", description="Path to SQLite database file")
    workspace_directory: Path = Field(default='./', description="Path to workspace directory")

CONFIG_FILENAME = "config.json"

_custom_config_path: Path | None = None
_workspace_directory: Path | None = None


def set_config_path(path: str | Path) -> None:
    global _custom_config_path
    _custom_config_path = Path(path).resolve()


def set_workspace_directory(directory: str | Path) -> None:
    global _workspace_directory
    _workspace_directory = Path(directory).resolve()


def _resolve_config_path() -> Path:
    if _custom_config_path is not None:
        return _custom_config_path
    return Path(__file__).resolve().parent.parent / CONFIG_FILENAME


def load_config() -> AppConfig:
    config_path = _resolve_config_path()

    if not config_path.is_file():
        print(
            f"Error: Configuration file not found at '{config_path}'.\n"
            f"Copy 'config.example.json' to '{CONFIG_FILENAME}' and fill in your values.",
            file=sys.stderr,
        )
        sys.exit(1)

    try:
        raw = json.loads(config_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"Error: Invalid JSON in '{config_path}': {exc}", file=sys.stderr)
        sys.exit(1)

    try:
        config = AppConfig.model_validate(raw)

        if _workspace_directory is not None:
            config.workspace_directory = _workspace_directory

            if not (config.workspace_directory / ".note-agent").is_dir():
                print(
                    f"Warning: The workspace directory '{config.workspace_directory}' does not contain '.note-agent'. "
                    f"Make sure to set the workspace directory to the root of your note repository.",
                    file=sys.stderr,
                )

            # Set the database path to be inside the workspace directory .note-agent folder
            config.database_path = str(config.workspace_directory / ".note-agent" / "db.sqlite")


        return config   
    except ValidationError as exc:
        print(
            f"Error: Invalid configuration in '{config_path}':\n{exc}", file=sys.stderr
        )
        sys.exit(1)
