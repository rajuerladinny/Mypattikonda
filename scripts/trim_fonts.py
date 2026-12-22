"""Make the site's own copies of three fonts with only the weights it uses (400 to 700), so phones download about
half as much, and the bold Telugu and Kannada letters for the share pictures the server draws. Run again after updating the font packages:

    pip install fonttools brotli && python scripts/trim_fonts.py

The fonts are under the SIL Open Font License 1.1, which allows this; each licence is kept next to the files."""
import shutil
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FRONTEND = Path(__file__).resolve().parents[1] / "frontend"
PACKAGES = FRONTEND / "node_modules" / "@fontsource-variable"
OUT = FRONTEND / "src" / "fonts"
BOLD = FRONTEND.parent / "backend" / "app" / "fonts"
FONTS = {"noto-sans-telugu": "telugu", "noto-sans-kannada": "kannada", "dm-sans": "latin"}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for package, script in FONTS.items():
        source = PACKAGES / package / "files" / f"{package}-{script}-wght-normal.woff2"
        font = instancer.instantiateVariableFont(TTFont(source), {"wght": (400, 700)})
        font.flavor = "woff2"
        target = OUT / f"{package}-400-700.woff2"
        font.save(target)
        shutil.copyfile(PACKAGES / package / "LICENSE", OUT / f"{package}-LICENSE.txt")
        if script != "latin":  # for the share pictures the server draws (backend/app/logos.py)
            BOLD.mkdir(exist_ok=True)
            bold = instancer.instantiateVariableFont(TTFont(source), {"wght": 700})
            bold.flavor = None
            bold.save(BOLD / f"{package}-bold.ttf")
            shutil.copyfile(PACKAGES / package / "LICENSE", BOLD / f"{package}-LICENSE.txt")
        print(f"{target.name}: {source.stat().st_size // 1024} KB -> {target.stat().st_size // 1024} KB")
