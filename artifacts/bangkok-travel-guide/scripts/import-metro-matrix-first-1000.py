#!/usr/bin/env python3
"""Replace the app's route matrix with the user's First 1000 Routes workbook."""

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
APP_ROOT = Path(__file__).resolve().parents[1]
INPUT_PATH = WORKSPACE_ROOT / "attached_assets" / "Bangkok_Transit_Matrix_First_1000_1793356912193.xlsx"
MATRIX_PATH = APP_ROOT / "src" / "data" / "metro-route-matrix.json"
DETAILS_PATH = APP_ROOT / "src" / "data" / "metro-route-details.json"
MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
OFFICE_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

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
    name.casefold(): line_name for name, line_name in LINE_ALIASES.items()
}
LINE_PATTERN = re.compile(
    "|".join(re.escape(name) for name in sorted(LINE_ALIASES, key=len, reverse=True)),
    re.IGNORECASE,
)
TRANSFER_PATTERN = re.compile(
    r"\b(?:transfer|interchange)\s+at\s+(.+?)(?=\s*(?:\([^)]*\)\s*)?->|$)",
    re.IGNORECASE,
)
NUMBER_PATTERN = re.compile(r"[-+]?(?:\d+(?:\.\d*)?|\.\d+)")
STATION_ALIASES = {
    "bang yai": "Sam Yaek Bang Yai",
    "pak kret": "Yaek Pak Kret",
    "phahonyothin 24": "Phahon Yothin 24",
    "suvarnabhumi": "Suvarnabhumi (Airport)",
}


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
                header = [values.get(column, "") for column in range(1, 12)]
            elif row_number >= 4 and values.get(1, "").strip():
                rows.append([values.get(column, "").strip() for column in range(1, 12)])
        return header, rows


def map_station(raw_name: str, stations: list[str]) -> str | None:
    folded = normalize(raw_name)
    ordered = sorted(stations, key=lambda station: len(normalize(station)), reverse=True)
    for station in ordered:
        station_key = normalize(station)
        if folded.startswith(station_key):
            return station
    for alias, canonical in STATION_ALIASES.items():
        if folded.startswith(alias):
            canonical_key = normalize(canonical)
            return next((station for station in stations if normalize(station) == canonical_key), None)
    return None


def parse_number(value: str, field: str) -> Decimal:
    match = NUMBER_PATTERN.search(value)
    if not match:
        raise ValueError(f"Missing {field} value: {value!r}")
    try:
        number = Decimal(match.group())
    except InvalidOperation as error:
        raise ValueError(f"Invalid {field} value: {value!r}") from error
    if not number.is_finite() or number < 0:
        raise ValueError(f"Invalid {field} value: {value!r}")
    return number


def parse_distance(value: str) -> float:
    return float(parse_number(value, "distance").quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def parse_whole_number(value: str, field: str) -> int:
    number = parse_number(value, field)
    if number != number.to_integral_value():
        raise ValueError(f"{field.capitalize()} must be a whole number: {value!r}")
    return int(number)


def parse_line_groups(description: str) -> list[list[str]]:
    if re.search(r"\b(?:feeder|local transfer)\b", description, re.IGNORECASE):
        return []
    sequence: list[str] = []
    for match in LINE_PATTERN.finditer(description):
        line_name = LINE_ALIASES_BY_NORMALIZED[match.group(0).casefold()]
        if not sequence or sequence[-1] != line_name:
            sequence.append(line_name)
    return [[line_name] for line_name in sequence]


def parse_transfer_stations(
    description: str,
    line_groups: list[list[str]],
    stations: list[str],
) -> list[str | None]:
    transfer_count = max(0, len(line_groups) - 1)
    if not transfer_count:
        return []
    candidates = [
        map_station(match.group(1).strip(), stations)
        for match in TRANSFER_PATTERN.finditer(description)
    ]
    if len(candidates) != transfer_count or any(candidate is None for candidate in candidates):
        return [None] * transfer_count
    return candidates


def route_pattern(description: str, stations: list[str]) -> dict:
    line_groups = parse_line_groups(description)
    return {
        "lineGroups": line_groups,
        "transferStations": parse_transfer_stations(description, line_groups, stations),
    }


def main() -> None:
    if not INPUT_PATH.is_file():
        raise FileNotFoundError(f"Route workbook not found: {INPUT_PATH}")
    source_matrix = json.loads(MATRIX_PATH.read_text(encoding="utf-8"))
    stations = source_matrix["stations"]
    station_ids = {normalize(name): index for index, name in enumerate(stations)}

    header, rows = read_first_sheet(INPUT_PATH)
    if len(rows) != 1000:
        raise ValueError(f"Expected 1,000 route rows, found {len(rows)}.")
    expected_headers = ("to (target station)", "from (origin station)", "route (primary)")
    actual_headers = tuple(normalize(header[index]) for index in (1, 2, 3))
    if actual_headers != expected_headers:
        raise ValueError(f"Unexpected route columns: {header!r}")

    patterns: list[dict] = []
    pattern_ids: dict[str, int] = {}
    details: list[list[int | float | str]] = []
    routes: list[list[int]] = []
    seen_pairs: dict[tuple[int, int], tuple] = {}
    skipped_unmatched_pairs = 0
    skipped_conflicting_pairs = 0

    def get_pattern_id(pattern: dict) -> int:
        key = json.dumps(pattern, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        if key not in pattern_ids:
            pattern_ids[key] = len(patterns)
            patterns.append(pattern)
        return pattern_ids[key]

    for row in rows:
        target_name = map_station(row[1], stations)
        origin_name = map_station(row[2], stations)
        if target_name is None or origin_name is None:
            skipped_unmatched_pairs += 1
            continue

        from_id = station_ids[normalize(origin_name)]
        to_id = station_ids[normalize(target_name)]
        primary_pattern = route_pattern(row[3], stations)
        alternate_pattern = route_pattern(row[7], stations)
        primary_distance = parse_distance(row[4])
        primary_time = parse_whole_number(row[5], "time")
        primary_fare = parse_whole_number(row[6], "fare")
        alternate_distance = parse_distance(row[8])
        alternate_time = parse_whole_number(row[9], "time")
        alternate_fare = parse_whole_number(row[10], "fare")

        route_signature = (
            primary_distance,
            primary_time,
            primary_fare,
            alternate_distance,
            alternate_time,
            alternate_fare,
            row[3],
            row[7],
        )
        pair_key = (from_id, to_id)
        previous_signature = seen_pairs.get(pair_key)
        if previous_signature is not None:
            if previous_signature != route_signature:
                skipped_conflicting_pairs += 1
                seen_pairs[pair_key] = ()
            continue
        seen_pairs[pair_key] = route_signature

        primary_pattern_id = get_pattern_id(primary_pattern)
        alternate_pattern_id = get_pattern_id(alternate_pattern)
        routes.append([
            from_id,
            to_id,
            primary_pattern_id,
            primary_fare,
            alternate_pattern_id,
            alternate_fare,
        ])
        details.append([
            from_id,
            to_id,
            primary_distance,
            primary_time,
            alternate_distance,
            alternate_time,
            row[3],
            row[7],
        ])

    detail_pairs = {(record[0], record[1]) for record in details}
    for record in list(details):
        reverse_pair = (record[1], record[0])
        if reverse_pair in detail_pairs:
            continue
        details.append([
            record[1],
            record[0],
            record[2],
            record[3],
            record[4],
            record[5],
            "",
            "",
        ])
        detail_pairs.add(reverse_pair)
    details.sort(key=lambda record: (record[0], record[1]))

    output_matrix = {
        "schemaVersion": 2,
        "source": INPUT_PATH.name,
        "stations": stations,
        "patterns": patterns,
        "routes": routes,
    }
    output_details = {
        "schemaVersion": 2,
        "source": INPUT_PATH.name,
        "sourceRowCount": len(rows),
        "routeCount": len(routes),
        "metricDetailCount": len(details),
        "skippedUnmatchedStationPairCount": skipped_unmatched_pairs,
        "skippedConflictingPairCount": skipped_conflicting_pairs,
        "routes": details,
    }
    MATRIX_PATH.write_text(
        json.dumps(output_matrix, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    DETAILS_PATH.write_text(
        json.dumps(output_details, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Replaced metro matrix with {len(routes)} routes from {len(rows)} rows; "
        f"{skipped_unmatched_pairs} unmatched and {skipped_conflicting_pairs} conflicting pairs skipped."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Metro route matrix import failed: {error}", file=sys.stderr)
        raise
