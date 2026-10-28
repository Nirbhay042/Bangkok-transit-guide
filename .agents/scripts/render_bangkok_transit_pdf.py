from pathlib import Path
import pymupdf as fitz

source = Path("attached_assets/BangkokTransitMap-261019-web_1793160222713.pdf")
out_dir = Path(".agents/outputs")
out_dir.mkdir(parents=True, exist_ok=True)

document = fitz.open(source)
print(f"pages={document.page_count}")
for page_number, page in enumerate(document):
    print(f"page={page_number + 1} size={page.rect.width:.1f}x{page.rect.height:.1f}")
    print(f"images={len(page.get_images(full=True))} drawings={len(page.get_drawings())} words={len(page.get_text('words'))}")
    corner_panels = [
        fitz.Rect(20, 49, 126, 172),
        fitz.Rect(715, 20, 822, 99),
        fitz.Rect(715, 99, 822, 158),
        fitz.Rect(716, 627, 822, 822),
    ]
    for rect in corner_panels:
        page.add_redact_annot(rect, fill=None, cross_out=False)
    page.apply_redactions(images=0, graphics=2, text=0)

    pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=True)
    png_path = out_dir / f"bangkok-transit-page-{page_number + 1}.png"
    pixmap.save(png_path)
    asset_path = Path("artifacts/bangkok-travel-guide/src/assets/bangkok-transit-network.svg")
    asset_path.parent.mkdir(parents=True, exist_ok=True)
    svg = page.get_svg_image(text_as_path=True)
    asset_path.write_text(svg, encoding="utf-8")
    print(f"rendered={png_path} asset={asset_path} svg_bytes={asset_path.stat().st_size}")
