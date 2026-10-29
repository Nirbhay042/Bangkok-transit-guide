#!/usr/bin/env python3
"""Convert the supplied Bangkok route workbooks into a compact route matrix."""

from __future__ import annotations

import json
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET


WORKSPACE_ROOT = Path(__file__).resolve().parents[3]
ATTACHMENTS_DIR = WORKSPACE_ROOT / "attached_assets"
OUTPUT_PATH = Path(__file__).resolve().parents[1] / "src" / "data" / "metro-route-matrix.json"
MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
OFFICE_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

LINE_ALIASES = {
    "pink line": "MRT Pink Line",
    "purple line": "MRT Purple Line",
    "blue line": "MRT Blue Line",
    "yellow line": "MRT Yellow Line",
    "sukhumvit": "Sukhumvit Line",
    "sukhumvit line": "Sukhumvit Line",
    "silom line": "Silom Line",
    "brt bangkok": "BRT Bangkok",
    "airport city line": "Airport City Line",
    "srt light red": "SRT Light Red Line",
    "srt light red line": "SRT Light Red Line",
    "srt dark red": "SRT Dark Red Line",
    "srt dark red line": "SRT Dark Red Line",
    "gold line": "APM Gold Line",
}


def column_index(cell_reference: str) -> int:
    letters = re.match(r"[A-Z]+", cell_reference)
    if not letters:
        raise ValueError(f"Invalid spreadsheet cell reference: {cell_reference}")
    result = 0
    for letter in letters.group():
        result = result * 26 + ord(letter) - ord("A") + 1
    return result


def read_first_sheet(path: Path) -> list[list[str]]:
    with zipfile.ZipFile(path) as workbook:
        workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
        relationship_xml = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
        relationships = {
            item.attrib["Id"]: item.attrib["Target"]
            for item in relationship_xml
        }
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

        rows: list[list[str]] = []
        for row in sheet_data:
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
            if values:
                rows.append([values.get(column, "") for column in range(1, 8)])
        return rows[2:]


def parse_fare(value: str, *, allow_na: bool) -> int | None:
    cleaned = value.strip().upper()
    if cleaned in {"N/A", "NA"}:
        if allow_na:
            return None
        raise ValueError("A primary route is missing its fare.")
    match = re.fullmatch(r"(\d+)\s*THB", cleaned)
    if not match:
        raise ValueError(f"Unrecognized fare value: {value!r}")
    return int(match.group(1))


def parse_line_group(value: str) -> list[str]:
    candidates = []
    for token in value.split("/"):
        normalized = re.sub(r"\s+", " ", token.strip()).casefold()
        try:
            line = LINE_ALIASES[normalized]
        except KeyError as error:
            raise ValueError(f"Unrecognized line name in route: {token!r}") from error
        if line not in candidates:
            candidates.append(line)
    if not candidates:
        raise ValueError(f"Empty line group in route: {value!r}")
    return candidates


def parse_route_pattern(description: str, from_station: str, to_station: str) -> dict | None:
    if description.strip().casefold().startswith("direct line"):
        return None

    parts = [part.strip() for part in description.split(" -> ")]
    if len(parts) < 3 or parts[0].casefold() != from_station.casefold():
        raise ValueError(f"Route start does not match spreadsheet row: {description!r}")
    if parts[-1].casefold() != to_station.casefold():
        raise ValueError(f"Route end does not match spreadsheet row: {description!r}")

    via_positions = [
        index for index, part in enumerate(parts)
        if part.casefold().startswith("via ")
    ]
    if not via_positions:
        raise ValueError(f"No transit line found in route: {description!r}")

    line_groups = [
        parse_line_group(parts[index][4:])
        for index in via_positions
    ]
    transfers: list[str | None] = []
    for previous, following in zip(via_positions, via_positions[1:]):
        transfer_description = next(
            (
                part for part in parts[previous + 1:following]
                if "interchange" in part.casefold()
            ),
            None,
        )
        if transfer_description is None:
            raise ValueError(f"Missing interchange description: {description!r}")

        if "/" in transfer_description:
            station_name = transfer_description.split("/", 1)[0].strip()
            transfers.append(station_name or None)
        else:
            transfers.append(None)

    return {"lineGroups": line_groups, "transferStations": transfers}


def main() -> None:
    workbooks = sorted(
        ATTACHMENTS_DIR.glob("Bangkok_Detailed_Routes_Part_*_New_Format_*.xlsx"),
        key=lambda path: int(re.search(r"Part_(\d+)", path.name).group(1)),
    )
    if len(workbooks) != 9:
        raise ValueError(f"Expected 9 route workbook parts, found {len(workbooks)}.")

    raw_records: list[dict] = []
    route_ids: list[int] = []
    station_names: set[str] = set()
    pair_keys: Counter[tuple[str, str]] = Counter()
    pattern_ids: dict[str, int] = {}
    patterns: list[dict] = []

    def get_pattern_id(pattern: dict) -> int:
        encoded = json.dumps(pattern, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        if encoded not in pattern_ids:
            pattern_ids[encoded] = len(patterns)
            patterns.append(pattern)
        return pattern_ids[encoded]

    for workbook_path in workbooks:
        for row in read_first_sheet(workbook_path):
            route_number, from_station, to_station, primary_text, primary_fare_text, alternate_text, alternate_fare_text = row
            if not route_number:
                continue
            route_match = re.fullmatch(r"Route\s+([\d,]+)", route_number.strip(), re.IGNORECASE)
            if not route_match:
                raise ValueError(f"Invalid route number: {route_number!r}")
            route_ids.append(int(route_match.group(1).replace(",", "")))
            from_station = from_station.strip()
            to_station = to_station.strip()
            station_names.update((from_station, to_station))

            primary_fare = parse_fare(primary_fare_text, allow_na=False)
            primary_pattern = parse_route_pattern(primary_text, from_station, to_station)
            if primary_pattern is None:
                raise ValueError(f"Primary route cannot be marked as direct: {route_number}")
            primary_pattern_id = get_pattern_id(primary_pattern)

            alternate_fare = parse_fare(alternate_fare_text, allow_na=True)
            alternate_pattern = parse_route_pattern(alternate_text, from_station, to_station)
            if (alternate_fare is None) != (alternate_pattern is None):
                raise ValueError(f"Alternate route/fare mismatch in {route_number}")
            alternate_pattern_id = get_pattern_id(alternate_pattern) if alternate_pattern else -1

            pair_key = tuple(sorted((from_station.casefold(), to_station.casefold())))
            pair_keys[pair_key] += 1
            raw_records.append({
                "from": from_station,
                "to": to_station,
                "primaryPattern": primary_pattern_id,
                "primaryFare": primary_fare,
                "alternatePattern": alternate_pattern_id,
                "alternateFare": alternate_fare if alternate_fare is not None else -1,
            })

    expected_pairs = len(station_names) * (len(station_names) - 1) // 2
    if len(raw_records) != 18_336 or len(station_names) != 192:
        raise ValueError(
            f"Unexpected workbook coverage: {len(raw_records)} pairs, "
            f"{len(station_names)} stations."
        )
    if len(pair_keys) != expected_pairs or any(count != 1 for count in pair_keys.values()):
        raise ValueError("The workbooks have missing or duplicate unordered station pairs.")
    if len(route_ids) != len(set(route_ids)) or sorted(route_ids) != list(range(1, len(route_ids) + 1)):
        raise ValueError("Route numbers are duplicated or not continuous from 1.")

    stations = sorted(station_names, key=str.casefold)
    station_ids = {station.casefold(): index for index, station in enumerate(stations)}
    records = [
        [
            station_ids[item["from"].casefold()],
            station_ids[item["to"].casefold()],
            item["primaryPattern"],
            item["primaryFare"],
            item["alternatePattern"],
            item["alternateFare"],
        ]
        for item in raw_records
    ]
    payload = {
        "schemaVersion": 1,
        "sourcePartCount": len(workbooks),
        "stationCount": len(stations),
        "pairCount": len(records),
        "stations": stations,
        "patterns": patterns,
        "routes": records,
    }
    OUTPUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {OUTPUT_PATH.relative_to(WORKSPACE_ROOT)}: "
        f"{len(stations)} stations, {len(records)} pairs, {len(patterns)} route patterns."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Route matrix import failed: {error}", file=sys.stderr)
        raise
