from pathlib import Path
from xml.sax.saxutils import escape, quoteattr
import math
import pymupdf as fitz

source = Path("attached_assets/BangkokTransitMap-261019-web_1793160222713.pdf")
out_dir = Path(".agents/outputs")
out_dir.mkdir(parents=True, exist_ok=True)


def make_route_overlay(page):
    source_pink = (0.959823, 0.599008, 0.689769)
    route_candidates = []
    drawings = page.get_drawings()
    for drawing in drawings:
        color = drawing.get("color")
        rect = drawing["rect"]
        if (
            color
            and max(abs(color[index] - source_pink[index]) for index in range(3)) < 0.002
            and rect.x0 < 215
            and rect.y0 < 190
            and rect.x1 > 760
            and rect.y1 > 263
        ):
            route_candidates.append(drawing)
    if len(route_candidates) != 1:
        raise RuntimeError(f"Expected one Nonthaburi–Min Buri Pink Line path, found {len(route_candidates)}")

    route = route_candidates[0]
    path_commands = []
    route_segments = []
    previous = None

    def point_text(point):
        return f"{point.x:.3f} {point.y:.3f}"

    def add_segment(start, end):
        route_segments.append(((start.x, start.y), (end.x, end.y)))

    for item in route["items"]:
        if item[0] == "l":
            start, end = item[1], item[2]
            if previous is None:
                path_commands.append(f"M {point_text(start)}")
            path_commands.append(f"L {point_text(end)}")
            add_segment(start, end)
            previous = end
        elif item[0] == "c":
            start, control1, control2, end = item[1:]
            if previous is None:
                path_commands.append(f"M {point_text(start)}")
            path_commands.append(
                f"C {point_text(control1)} {point_text(control2)} {point_text(end)}"
            )
            samples = []
            for step in range(41):
                t = step / 40
                u = 1 - t
                samples.append(
                    (
                        u**3 * start.x
                        + 3 * u**2 * t * control1.x
                        + 3 * u * t**2 * control2.x
                        + t**3 * end.x,
                        u**3 * start.y
                        + 3 * u**2 * t * control1.y
                        + 3 * u * t**2 * control2.y
                        + t**3 * end.y,
                    )
                )
            route_segments.extend(zip(samples, samples[1:]))
            previous = end
        else:
            raise RuntimeError(f"Unsupported Pink Line drawing item: {item[0]}")

    def distance_to_route(x, y):
        closest = float("inf")
        for (x0, y0), (x1, y1) in route_segments:
            dx, dy = x1 - x0, y1 - y0
            length_squared = dx * dx + dy * dy
            if not length_squared:
                distance = math.hypot(x - x0, y - y0)
            else:
                ratio = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / length_squared))
                distance = math.hypot(x - (x0 + ratio * dx), y - (y0 + ratio * dy))
            closest = min(closest, distance)
        return closest

    station_centers = []
    for drawing in drawings:
        fill = drawing.get("fill")
        rect = drawing["rect"]
        if (
            not fill
            or max(abs(fill[index] - source_pink[index]) for index in range(3)) >= 0.002
            or not (5.5 <= rect.width <= 10 and 5.5 <= rect.height <= 10)
        ):
            continue
        cx, cy = (rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2
        if distance_to_route(cx, cy) <= 2.5:
            inner_radius = min(3.189, min(rect.width, rect.height) / 2 - 1.063)
            station_centers.append((cx, cy, inner_radius))

    overlay_parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 841.89 841.89" '
        'preserveAspectRatio="none" aria-label="MRT Pink Line, Nonthaburi Civic Center to Min Buri">',
        f'<path d="{" ".join(path_commands)}" fill="none" stroke="#e91e82" '
        f'stroke-width="{route["width"]:.3f}" stroke-linecap="butt" stroke-linejoin="miter"/>',
    ]
    for cx, cy, radius in station_centers:
        overlay_parts.append(
            f'<circle cx="{cx:.3f}" cy="{cy:.3f}" r="{radius:.3f}" fill="#ffffff"/>'
        )
    overlay_parts.append("</svg>")
    return "\n".join(overlay_parts), len(station_centers)


document = fitz.open(source)
print(f"pages={document.page_count}")
for page_number, page in enumerate(document):
    print(f"page={page_number + 1} size={page.rect.width:.1f}x{page.rect.height:.1f}")
    print(f"images={len(page.get_images(full=True))} drawings={len(page.get_drawings())} words={len(page.get_text('words'))}")
    route_overlay, station_count = make_route_overlay(page)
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

    text_overlay_path = Path(
        "artifacts/bangkok-travel-guide/src/assets/bangkok-transit-map-copy-text.svg"
    )
    overlay_parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 841.89 841.89" '
        'preserveAspectRatio="none" aria-label="Clickable map location labels">'
    ]
    label_count = 0
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                text = span["text"].strip()
                if len(text) < 2:
                    continue
                x0, y0, x1, y1 = span["bbox"]
                origin_x, origin_y = span["origin"]
                overlay_parts.append(
                    '<text class="metro-map-copy-target" '
                    f'data-map-copy={quoteattr(text)} '
                    f'data-map-x0="{x0:.3f}" data-map-y0="{y0:.3f}" '
                    f'data-map-x1="{x1:.3f}" data-map-y1="{y1:.3f}" '
                    f'x="{origin_x:.3f}" y="{origin_y:.3f}" '
                    f'font-size="{span["size"]:.3f}" fill="transparent" '
                    'pointer-events="all" '
                    'style="user-select:text;-webkit-user-select:text;cursor:pointer">'
                    f'{escape(text)}</text>'
                )
                label_count += 1
    overlay_parts.append("</svg>")
    text_overlay_path.write_text("\n".join(overlay_parts), encoding="utf-8")

    route_overlay_path = Path(
        "artifacts/bangkok-travel-guide/src/assets/bangkok-pink-line-highlight.svg"
    )
    route_overlay_path.write_text(route_overlay, encoding="utf-8")

    print(
        f"rendered={png_path} asset={asset_path} svg_bytes={asset_path.stat().st_size} "
        f"copy_targets={label_count} overlay_bytes={text_overlay_path.stat().st_size} "
        f"pink_line_station_masks={station_count}"
    )
