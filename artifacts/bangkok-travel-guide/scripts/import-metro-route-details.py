#!/usr/bin/env python3
"""Import unambiguous distance and journey-time details from route batches."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
import zipfile
from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from xml.etree import ElementTree as ET


WORKSPACE_ROOT = Path(__file__).resolve().parents[3]
ATTACHMENTS_DIR = WORKSPACE_ROOT / "attached_assets"
APP_ROOT = Path(__file__).resolve().parents[1]
MATRIX_PATH = APP_ROOT / "src" / "data" / "metro-route-matrix.json"
OUTPUT_PATH = APP_ROOT / "src" / "data" / "metro-route-details.json"
MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
OFFICE_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

STATION_ALIASES = {
    "bang yai": "sam yaek bang yai",
    "pak kret": "yaek pak kret",
    "phahonyothin 24": "phahon yothin 24",
    "suvarnabhumi": "suvarnabhumi (airport)",
}

LINE_ALIASES = {
    "MRT Pink Line": "MRT Pink Line",
    "MRT Purple Line": "MRT Purple Line",
    "MRT Blue Line": "MRT Blue Line",
    "MRT Yellow Line": "MRT Yellow Line",
    "BTS Sukhumvit Line": "Sukhumvit Line",
    "Sukhumvit Line": "Sukhumvit Line",
    "BTS Silom Line": "Silom Line",
    "Silom Line": "Silom Line",
    "Airport City Line": "Airport City Line",
    "Airport Rail Link": "Airport City Line",
    "SRT Light Red Line": "SRT Light Red Line",
    "SRT Dark Red Line": "SRT Dark Red Line",
    "APM Gold Line": "APM Gold Line",
    "Gold Line": "APM Gold Line",
    "BRT Bangkok": "BRT Bangkok",
}
LINE_ALIASES_BY_NORMALIZED = {
    name.casefold(): line_name
    for name, line_name in LINE_ALIASES.items()
}
LINE_PATTERN = re.compile(
    "|".join(re.escape(name) for name in sorted(LINE_ALIASES, key=len, reverse=True)),
    re.IGNORECASE,
)


def normalize(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).strip().casefold().split())


def column_index(cell_reference: str) -> int:
    match = re.match(r"[A-Z]+", cell_reference)
    if not match:
        raise ValueError(f"Invalid spreadsheet cell reference: {cell_reference}")
    result = 0
    for letter in match.group():
        result = result * 26 + ord(letter) - ord("A") + 1
    return result


def read_first_sheet(path: Path) -> tuple[list[str], list[list[str]]]:
    with zipfile.ZipFile(path) as workbook:
        workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
        relationship_xml = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
        relationships = {item.attrib["Id"]: item.attrib["Target"] for item in relationship_xml}
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in workbook.namelist():
            strings_xml = ET.fromstring(workbook.read("xl/sharedStrings.xml"))
            shared_strings = [
                "".join(text.text or "" for text in item.iter(f"{{{MAIN_NS}}}t"))
                for item in strings_xml
            ]

        sheets = workbook_xml.find(f"{{{MAIN_NS}}}sheets")
        if sheets is None or not list(sheets):
            raise ValueError(f"No worksheet found in {path.name}")
        sheet = list(sheets)[0]
        target = relationships[sheet.attrib[f"{{{OFFICE_REL_NS}}}id"]].lstrip("/")
        sheet_path = target if target.startswith("xl/") else f"xl/{target}"
        sheet_xml = ET.fromstring(workbook.read(sheet_path))
        sheet_data = sheet_xml.find(f"{{{MAIN_NS}}}sheetData")
        if sheet_data is None:
            raise ValueError(f"No worksheet data found in {path.name}")

        header: list[str] = []
        rows: list[list[str]] = []
        for row in sheet_data:
            if not row.tag.endswith("}row"):
                continue
            row_number = int(row.attrib.get("r", "0"))
            values: dict[int, str] = {}
            for cell in row:
                if not cell.tag.endswith("}c"):
                    continue
                column = column_index(cell.attrib["r"])
                value_node = cell.find(f"{{{MAIN_NS}}}v")
                value = value_node.text if value_node is not None else ""
                if cell.attrib.get("t") == "s" and value:
                    value = shared_strings[int(value)]
                elif cell.attrib.get("t") == "inlineStr":
                    value = "".join(
                        text.text or "" for text in cell.iter(f"{{{MAIN_NS}}}t")
                    )
                values[column] = value or ""

            if row_number == 3:
                header = [values.get(column, "") for column in range(1, 11)]
            elif row_number >= 4 and values.get(1, "").strip() and values.get(2, "").strip():
                rows.append([values.get(column, "").strip() for column in range(1, 11)])
        return header, rows


def parse_decimal(value: str, field: str) -> Decimal:
    try:
        parsed = Decimal(value.strip())
    except (InvalidOperation, AttributeError) as error:
        raise ValueError(f"Invalid {field} value: {value!r}") from error
    if not parsed.is_finite() or parsed < 0:
        raise ValueError(f"Invalid {field} value: {value!r}")
    return parsed


def parse_distance(value: str) -> Decimal:
    return parse_decimal(value, "distance").quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def parse_integer(value: str, field: str) -> int:
    parsed = parse_decimal(value, field)
    if parsed != parsed.to_integral_value():
        raise ValueError(f"{field.capitalize()} must be a whole number: {value!r}")
    return int(parsed)


def parse_line_groups(description: str) -> list[list[str]]:
    sequence: list[str] = []
    for match in LINE_PATTERN.finditer(description):
        line_name = LINE_ALIASES_BY_NORMALIZED[match.group(0).casefold()]
        if not sequence or sequence[-1] != line_name:
            sequence.append(line_name)
    return [[line_name] for line_name in sequence]


def parse_row(row: list[str], workbook_name: str) -> dict:
    if len(row) < 10:
        raise ValueError(f"Incomplete row in {workbook_name}: {row!r}")
    primary_distance = parse_distance(row[3])
    primary_fare = parse_integer(row[4], "fare")
    primary_time = parse_integer(row[5], "time")
    alternate_distance = parse_distance(row[7])
    alternate_fare = parse_integer(row[8], "fare")
    alternate_time = parse_integer(row[9], "time")
    return {
        "from": normalize(row[0]),
        "to": normalize(row[1]),
        "primaryDistance": primary_distance,
        "primaryFare": primary_fare,
        "primaryTime": primary_time,
        "primaryLineGroups": parse_line_groups(row[2]),
        "alternateDistance": alternate_distance,
        "alternateFare": alternate_fare,
        "alternateTime": alternate_time,
        "alternateLineGroups": parse_line_groups(row[6]),
        "source": workbook_name,
    }


def metric_key(record: dict) -> tuple:
    return (
        record["primaryDistance"],
        record["primaryFare"],
        record["primaryTime"],
        record["alternateDistance"],
        record["alternateFare"],
        record["alternateTime"],
    )


def main() -> None:
    batches: dict[int, list[Path]] = defaultdict(list)
    for path in ATTACHMENTS_DIR.glob("BKKMetroPulse_Routes_Batch_*.xlsx"):
        match = re.search(r"_Batch_(\d+)_", path.name)
        if match and 1 <= int(match.group(1)) <= 37:
            batch_number = int(match.group(1))
            batches[batch_number].append(path)
    expected_batches = set(range(1, 38))
    if batches.keys() != expected_batches:
        missing = sorted(expected_batches - batches.keys())
        raise ValueError(f"Expected route batches 1–37; missing batches: {missing}")

    workbooks: list[tuple[Path, list[str], list[list[str]]]] = []
    for batch_number in sorted(batches):
        seen_contents: set[tuple] = set()
        for path in sorted(batches[batch_number]):
            header, rows = read_first_sheet(path)
            fingerprint = (tuple(header), tuple(tuple(row) for row in rows))
            if fingerprint in seen_contents:
                continue
            seen_contents.add(fingerprint)
            workbooks.append((path, header, rows))

    matrix = json.loads(MATRIX_PATH.read_text(encoding="utf-8"))
    station_ids = {normalize(name): index for index, name in enumerate(matrix["stations"])}
    matrix_pairs = {
        tuple(sorted((record[0], record[1])))
        for record in matrix["routes"]
    }

    grouped: dict[tuple[str, str], list[dict]] = defaultdict(list)
    source_row_count = 0
    for workbook_path, header, rows in workbooks:
        if normalize(header[0]) != "from" or normalize(header[1]) != "to":
            raise ValueError(f"Unexpected route columns in {workbook_path.name}: {header!r}")
        if not all(header[index] for index in (2, 3, 4, 5, 6, 7, 8, 9)):
            raise ValueError(f"Missing route detail columns in {workbook_path.name}.")
        source_row_count += len(rows)
        for row in rows:
            record = parse_row(row, workbook_path.name)
            record["from"] = STATION_ALIASES.get(record["from"], record["from"])
            record["to"] = STATION_ALIASES.get(record["to"], record["to"])
            grouped[(record["from"], record["to"])].append(record)

    routes: list[list[int | float]] = []
    skipped_conflicting_pairs = 0
    skipped_unmatched_station_pairs = 0
    skipped_missing_matrix_pairs = 0

    for (from_name, to_name), records in grouped.items():
        distinct_metrics = {metric_key(record) for record in records}
        if len(distinct_metrics) > 1:
            skipped_conflicting_pairs += 1
            continue
        from_id = station_ids.get(from_name)
        to_id = station_ids.get(to_name)
        if from_id is None or to_id is None:
            skipped_unmatched_station_pairs += 1
            continue
        if from_id == to_id:
            skipped_unmatched_station_pairs += 1
            continue
        if tuple(sorted((from_id, to_id))) not in matrix_pairs:
            skipped_missing_matrix_pairs += 1
            continue

        record = records[0]
        alternate_group_variants = {
            tuple(tuple(group) for group in candidate["alternateLineGroups"])
            for candidate in records
        }
        alternate_line_groups = (
            record["alternateLineGroups"]
            if len(alternate_group_variants) == 1
            else []
        )
        routes.append([
            from_id,
            to_id,
            float(record["primaryDistance"]),
            record["primaryTime"],
            float(record["alternateDistance"]),
            record["alternateTime"],
            record["alternateFare"],
            alternate_line_groups,
        ])

    routes.sort(key=lambda record: (record[0], record[1]))
    payload = {
        "schemaVersion": 1,
        "sourceBatchCount": len(batches),
        "sourceWorkbookCount": len(workbooks),
        "sourceRowCount": source_row_count,
        "skippedConflictingPairCount": skipped_conflicting_pairs,
        "skippedUnmatchedStationPairCount": skipped_unmatched_station_pairs,
        "skippedMissingMatrixPairCount": skipped_missing_matrix_pairs,
        "routes": routes,
    }
    OUTPUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {OUTPUT_PATH.relative_to(WORKSPACE_ROOT)}: {len(routes)} route pairs; "
        f"{skipped_conflicting_pairs} conflicting and "
        f"{skipped_unmatched_station_pairs} unmatched pairs skipped."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Metro route details import failed: {error}", file=sys.stderr)
        raise
