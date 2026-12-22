"""Prints one share of the test files, so CI can run the suite on several machines at once.

    python tests/split.py 1 4    # the files for machine 1 of 4

Files go, biggest first (by number of tests), to the share with the least so far. Every file is in exactly one share;
a new test file is picked up by itself."""
import re
import sys
from pathlib import Path


def shares(folder: Path, count: int) -> list[list[str]]:
    sizes = {str(p.relative_to(folder.parent)): len(re.findall(r"^\s*(?:async )?def test_|parametrize", p.read_text(encoding="utf-8"), re.M)) + 1
             for p in sorted(folder.rglob("test_*.py"))}
    out: list[list[str]] = [[] for _ in range(count)]
    load = [0] * count
    for name in sorted(sizes, key=lambda n: (-sizes[n], n)):
        i = load.index(min(load))
        out[i].append(name)
        load[i] += sizes[name]
    return out


if __name__ == "__main__":
    share, count = int(sys.argv[1]), int(sys.argv[2])
    if not 1 <= share <= count:
        sys.exit("share must be between 1 and the number of machines")
    print("\n".join(shares(Path(__file__).parent, count)[share - 1]))
