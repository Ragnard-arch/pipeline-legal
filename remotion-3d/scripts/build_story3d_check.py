from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT.parent / "out"
STILLS = [
    "s3-night.png",
    "s3-phone.png",
    "s3-walk.png",
    "s3-rent.png",
    "s3-split.png",
    "s3-lamp.png",
    "s3-pages.png",
    "s3-sofa.png",
]


def main() -> None:
    cell_w, cell_h = 540, 960
    sheet = Image.new("RGB", (cell_w * 4, cell_h * 2), (4, 18, 14))
    for index, name in enumerate(STILLS):
        still = Image.open(ROOT / "out" / name).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        sheet.paste(still, ((index % 4) * cell_w, (index // 4) * cell_h))
    target = OUT_DIR / "reel-3d-figurines-check.png"
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target, quality=95)
    print(f"Wrote {target} {sheet.size}")


if __name__ == "__main__":
    main()
