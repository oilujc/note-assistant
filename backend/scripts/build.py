import argparse
import shutil
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
SPEC_FILE = ROOT / "backend.spec"
DIST_DIR = ROOT / "dist" / "note-assistant-backend"
EXE_NAME = "note-assistant-backend.exe"
TAURI_RESOURCES = ROOT.parent / "note-agent" / "src-tauri" / "resources"


def run(cmd: list[str]) -> None:
    result = subprocess.run(cmd, cwd=ROOT)
    if result.returncode != 0:
        raise SystemExit(result.returncode)


def ensure_spec() -> None:
    if SPEC_FILE.is_file():
        return

    print("Spec file not found. Generating base spec with pyi-makespec...")
    run(
        [
            "uv",
            "run",
            "pyi-makespec",
            "--name",
            "note-assistant-backend",
            "--onedir",
            "app/__main__.py",
        ]
    )
    print(
        "Generated base spec. Replace it with project-specific backend.spec configuration and run again."
    )
    raise SystemExit(1)


def copy_config_template() -> None:
    source = ROOT / "config.example.json"
    target = DIST_DIR / "config.example.json"
    if source.is_file():
        shutil.copy2(source, target)


def copy_to_tauri() -> None:
    if not TAURI_RESOURCES.is_dir():
        print(f"Tauri resources directory not found: {TAURI_RESOURCES}", file=sys.stderr)
        print("Run 'pnpm install' in note-agent first to create resources folder", file=sys.stderr)
        return

    target_exe = TAURI_RESOURCES / EXE_NAME
    target_internal = TAURI_RESOURCES / "_internal"

    shutil.copy2(DIST_DIR / EXE_NAME, target_exe)
    print(f"Copied {EXE_NAME} to {TAURI_RESOURCES}")

    if (DIST_DIR / "_internal").is_dir():
        if target_internal.is_dir():
            shutil.rmtree(target_internal)
        shutil.copytree(DIST_DIR / "_internal", target_internal)
        print(f"Copied _internal to {TAURI_RESOURCES}")

    config_example = DIST_DIR / "config.example.json"
    if config_example.is_file():
        shutil.copy2(config_example, TAURI_RESOURCES / "config.example.json")
        print(f"Copied config.example.json to {TAURI_RESOURCES}")


def build(clean: bool) -> None:
    ensure_spec()

    cmd = ["uv", "run", "pyinstaller", "backend.spec", "--noconfirm"]
    if clean:
        cmd.append("--clean")

    run(cmd)

    if not DIST_DIR.is_dir():
        print("Build finished, but dist directory was not created.", file=sys.stderr)
        raise SystemExit(1)

    exe_path = DIST_DIR / EXE_NAME
    if not exe_path.is_file():
        print("Build finished, but executable was not found.", file=sys.stderr)
        raise SystemExit(1)

    copy_config_template()
    copy_to_tauri()

    print("Build complete")
    print(f"Executable: {exe_path}")
    print("Run example:")
    print(
        f'  "{exe_path}" --config "{DIST_DIR / "config.json"}" --host 127.0.0.1 --port 8000'
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build binary with PyInstaller")
    parser.add_argument(
        "--no-clean",
        action="store_true",
        help="Do not pass --clean to pyinstaller",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    build(clean=not args.no_clean)


if __name__ == "__main__":
    main()
