import argparse
import json
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(prog="linecount", description="Count lines in a text file.")
    parser.add_argument("path", type=Path)
    parser.add_argument("--json", action="store_true", help="Print the count as JSON.")
    args = parser.parse_args()

    try:
        with args.path.open(encoding="utf-8") as source:
            count = sum(1 for _ in source)
    except (OSError, UnicodeError):
        parser.exit(1, "linecount: unable to read input\n")

    if args.json:
        print(json.dumps({"line_count": count}))
    else:
        print(count)


if __name__ == "__main__":
    main()
