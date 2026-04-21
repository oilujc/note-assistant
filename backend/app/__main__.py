import argparse

import uvicorn

from app.config import set_config_path, set_workspace_directory


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="note-assistant-backend",
        description="Note Assistant Backend Server",
    )
    parser.add_argument(
        "--config",
        default="config.json",
        help="Path to configuration file (default: config.json)",
    )
    parser.add_argument(
        "--workspace",
        default='./',
        help="set workspace directory (default: current directory)",
    )
    parser.add_argument(
        "--host",
        default="0.0.0.0",
        help="Bind socket to this host (default: 0.0.0.0)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8000,
        help="Bind socket to this port (default: 8000)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    set_workspace_directory(args.workspace)
    set_config_path(args.config)

    from app.main import app

    uvicorn.run(app, host=args.host, port=args.port)


if __name__ == "__main__":
    main()
