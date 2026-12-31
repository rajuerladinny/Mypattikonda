from pathlib import Path

from tests.split import SLOW, shares


def test_every_test_file_runs_on_exactly_one_machine():
    folder = Path(__file__).parent
    files = sorted(str(p.relative_to(folder.parent)) for p in folder.rglob("test_*.py"))
    for count in (1, 3, 4):
        got = shares(folder, count)
        assert all(got) and sorted(name for share in got for name in share) == files
    assert set(SLOW) <= {Path(name).name for name in files}  # a renamed file would lose its time
