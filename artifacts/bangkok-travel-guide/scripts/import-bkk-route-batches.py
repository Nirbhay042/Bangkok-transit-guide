#!/usr/bin/env python3
"""Import the 37 supplied BKKMetroPulse route batches into the app's compact matrix."""

from __future__ import annotations

import json
import math
import re
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[3]
ATTACHMENTS = ROOT / "attached_assets"
DATA_DIR = Path(__file__).resolve().parents[1] / "src" / "data"
MATRIX_PATH = DATA_DIR / "metro-route-matrix.json"
DETAILS_PATH = DATA_DIR / "metro-route-details.json"
MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def column_index(reference: str) -> int:
    letters = re.match(r"[A-Z]+", reference)
    if not letters:
        raise ValueError(f"Invalid cell reference: {reference}")
    value = 0
    for letter in letters.group():
        value = value * 26 + ord(letter) - ord("A") + 1
    return value


def read_first_sheet(path: Path) -> list[list[str]]:
    with zipfile.ZipFile(path) as workbook:
        names = set(workbook.namelist())
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(workbook.read("xl/sharedStrings.xml"))
            shared = [
                "".join(node.text or "" for node in item.iter(f"{{{MAIN_NS}}}t"))
                for item in root
            ]

        workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
        relationships_xml = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
        relationships = {
            item.attrib["Id"]: item.attrib["Target"]
            for item in relationships_xml
        }
        sheets = workbook_xml.find(f"{{{MAIN_NS}}}sheets")
        if sheets is None or not list(sheets):
            raise ValueError(f"No worksheet in {path.name}")
        first_sheet = list(sheets)[0]
        target = relationships[first_sheet.attrib[f"{{{REL_NS}}}id"]].lstrip("/")
        sheet_path = target if target.startswith("xl/") else f"xl/{target}"
        sheet_xml = ET.fromstring(workbook.read(sheet_path))
        sheet_data = sheet_xml.find(f"{{{MAIN_NS}}}sheetData")
        if sheet_data is None:
            raise ValueError(f"No rows in {path.name}")

        rows: list[list[str]] = []
        for row in sheet_data:
            values: dict[int, str] = {}
            for cell in row:
                if not cell.tag.endswith("}c"):
                    continue
                col = column_index(cell.attrib["r"])
                value_node = cell.find(f"{{{MAIN_NS}}}v")
                value = value_node.text if value_node is not None else ""
                if cell.attrib.get("t") == "s" and value:
                    value = shared[int(value)]
                elif cell.attrib.get("t") == "inlineStr":
                    value = "".join(
                        node.text or "" for node in cell.iter(f"{{{MAIN_NS}}}t")
                    )
                values[col] = value or ""
            if values:
                rows.append([values.get(col, "") for col in range(1, 11)])
        return rows[2:]  # title row, header row, then route records


def parse_metric(value: str, name: str, *, integer: bool = False) -> float:
    cleaned = value.strip().replace(",", "")
    if cleaned.upper() in {"", "N/A", "NA", "NOT PROVIDED", "-"}:
        return -1
    number = float(re.sub(r"[^0-9.+-]", "", cleaned))
    if not math.isfinite(number) or number < 0:
        raise ValueError(f"Invalid {name}: {value!r}")
    if integer and not number.is_integer():
        raise ValueError(f"Expected integer {name}: {value!r}")
    return int(number) if integer else round(number, 3)


def normalized_pair(from_name: str, to_name: str) -> tuple[str, str]:
    return tuple(sorted((from_name.strip().casefold(), to_name.strip().casefold())))


def canonical_workbooks() -> list[Path]:
    by_batch: dict[int, list[Path]] = {}
    for path in ATTACHMENTS.glob("BKKMetroPulse_Routes_Batch_*.xlsx"):
        match = re.search(r"Batch_(\d+)_", path.name)
        if match:
            by_batch.setdefault(int(match.group(1)), []).append(path)
    expected = set(range(1, 38))
    if set(by_batch) != expected:
        missing = sorted(expected - set(by_batch))
        raise ValueError(f"Expected route batches 1–37; missing {missing}")

    chosen: list[Path] = []
    for batch in sorted(by_batch):
        candidates = sorted(
            by_batch[batch],
            key=lambda path: ("_(1)_" in path.name, path.name),
        )
        canonical = [path for path in candidates if "_(1)_" not in path.name]
        if not canonical:
            raise ValueError(f"No canonical workbook for batch {batch}")
        chosen.append(canonical[0])
    return chosen


def main() -> None:
    workbooks = canonical_workbooks()
    options_by_pair: dict[tuple[str, str], list[dict]] = {}
    all_rows = 0
    option_sequence = 0
    for workbook in workbooks:
        for row in read_first_sheet(workbook):
            if len(row) < 10 or not row[0].strip() or not row[1].strip():
                continue
            all_rows += 1
            from_name, to_name = row[0].strip(), row[1].strip()
            if from_name.casefold() == to_name.casefold():
                continue
            pair = normalized_pair(from_name, to_name)
            options = options_by_pair.setdefault(pair, [])
            for description, distance_text, fare_text, time_text, is_alternate in (
                (row[2], row[3], row[4], row[5], False),
                (row[6], row[7], row[8], row[9], True),
            ):
                distance = parse_metric(distance_text, "route distance")
                fare = parse_metric(fare_text, "route fare", integer=True)
                time = parse_metric(time_text, "route time", integer=True)
                option_sequence += 1
                if distance < 0 or fare < 0 or time < 0:
                    continue
                options.append({
                    "from": from_name,
                    "to": to_name,
                    "description": description.strip(),
                    "distance": distance,
                    "fare": fare,
                    "time": time,
                    "isAlternate": is_alternate,
                    "sequence": option_sequence,
                })

    # The batches repeat many station pairs with different route options. The
    # requested behavior is to keep the shortest supplied distance and its
    # matching fare/time instead of discarding those pairs as conflicts.
    conflicting_pairs = sum(
        1 for options in options_by_pair.values()
        if len({(o["distance"], o["fare"], o["time"]) for o in options}) > 1
    )
    selected_by_pair = {
        pair: min(
            options,
            key=lambda option: (
                option["distance"],
                option["isAlternate"],
                option["sequence"],
            ),
        )
        for pair, options in options_by_pair.items()
        if options
    }
    stations = sorted(
        {
            name
            for record in selected_by_pair.values()
            for name in (record["from"], record["to"])
        },
        key=str.casefold,
    )
    station_ids = {name.casefold(): index for index, name in enumerate(stations)}
    rows = sorted(
        selected_by_pair.values(),
        key=lambda record: (record["from"].casefold(), record["to"].casefold()),
    )

    matrix_routes = []
    details_routes = []
    for record in rows:
        from_id = station_ids[record["from"].casefold()]
        to_id = station_ids[record["to"].casefold()]
        matrix_routes.append([
            from_id,
            to_id,
            0,
            record["fare"],
            -1,
            -1,
        ])
        details_routes.append([
            from_id,
            to_id,
            record["distance"],
            record["time"],
            -1,
            -1,
            record["description"],
            "",
        ])

    metadata = {
        "schemaVersion": 4,
        "source": [path.name for path in workbooks],
        "sourceBatchCount": len(workbooks),
        "sourceRowCount": all_rows,
        "candidateOptionCount": sum(len(options) for options in options_by_pair.values()),
        "routeCount": len(rows),
        "stationCount": len(stations),
        "coalescedDuplicatePairCount": sum(
            1 for options in options_by_pair.values() if len(options) > 1
        ),
        "sourcePairConflictCount": conflicting_pairs,
    }
    matrix = {
        **metadata,
        "stations": stations,
        "patterns": [{"lineGroups": [], "transferStations": []}],
        "routes": matrix_routes,
    }
    details = {
        **metadata,
        "metricDetailCount": len(details_routes),
        "routes": details_routes,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    MATRIX_PATH.write_text(json.dumps(matrix, ensure_ascii=False, separators=(",", ":")) + "\n")
    DETAILS_PATH.write_text(json.dumps(details, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(json.dumps({
        "workbooks": len(workbooks),
        "sourceRows": all_rows,
        "stations": len(stations),
        "routes": len(rows),
        "duplicatePairsResolvedByShortestDistance": metadata["coalescedDuplicatePairCount"],
        "pairsWithDifferentSourceMetrics": conflicting_pairs,
        "matrix": str(MATRIX_PATH),
        "details": str(DETAILS_PATH),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
