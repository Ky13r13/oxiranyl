import argparse
from pathlib import Path
import sys

from .report import generate


def main():
    parser = argparse.ArgumentParser(description="Oxiranyl | Offline V2000 inspection")
    commands = parser.add_subparsers(required=True, dest="command")
    benchmark = commands.add_parser("benchmark", help="run a fixed public benchmark offline")
    benchmark.add_argument("study", choices=("docking", "bbb"))
    gui = commands.add_parser("gui", help="open the local Oxiranyl workspace")
    gui.add_argument("--no-browser", action="store_true", help="only print the local address")
    gui.add_argument("--port", type=int, default=0, help="local port (default: automatic)")
    for name, help_text in (("inspect", "inspect V2000 MOL/SDF"),
                            ("properties", "calculate experimental RDKit descriptors offline")):
        command = commands.add_parser(name, help=help_text)
        command.add_argument("input", type=Path)
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.command == "benchmark":
            from .studies import execute
            print(execute(args.study) / "report.json")
            return 0
        if args.command == "gui":
            from .gui import launch
            if not 0 <= args.port <= 65535:
                parser.error("invalid port")
            launch(args.port, not args.no_browser)
            return 0
        if args.command == "properties":
            from .properties import generate_properties
            rejected = generate_properties(args.input, args.output)
            print(f"Saved {args.output / 'properties.json'} ({rejected} rejected)")
            return int(rejected > 0)
        generate(args.input, args.output)
    except (OSError, ValueError) as exc:
        prefix = "Benchmark" if args.command == "benchmark" else "Inspection"
        print(f"{prefix} failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
