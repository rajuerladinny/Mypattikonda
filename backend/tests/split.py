"""Prints one share of the test files, so CI can run the suite on several machines at once.

    python tests/split.py 1 4    # the files for machine 1 of 4

Files go, longest first, to the share with the least so far. Every file is in exactly one share; a new test file is
picked up by itself. The times are rough and only affect the balance."""
import re
import sys
from pathlib import Path


# Seconds for the few files that take far longer than their number of tests says (pytest --durations=20 shows them).
SLOW = {"test_discovery.py": 225, "test_bootstrap.py": 75, "test_same_place.py": 20, "test_main_copy.py": 20, "test_seo.py": 40}
USUAL = 0.5  # seconds for any other test


def shares(folder: Path, count: int) -> list[list[str]]:
    sizes = {str(p.relative_to(folder.parent)): SLOW.get(p.name)
             or USUAL * (len(re.findall(r"^\s*(?:async )?def test_|parametrize", p.read_text(encoding="utf-8"), re.M)) + 1)
             for p in sorted(folder.rglob("test_*.py"))}
    out: list[list[str]] = [[] for _ in range(count)]
    load = [0.0] * count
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
