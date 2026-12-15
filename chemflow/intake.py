"""Strict subset of text V2000. All line numbers are one-based."""
from io import StringIO
import re


def integers(line, count):
    fields = [line[i:i+3] for i in range(0, count * 3, 3)]
    if any(len(field) != 3 or not re.fullmatch(r" *[0-9]+", field) for field in fields):
        raise ValueError("expected three-column unsigned integers")
    return tuple(map(int, fields))


def parse_record(lines, sdf):
    if len(lines) < 5 or not lines[3].rstrip().endswith(" V2000"):
        raise ValueError("export V2000 with three header lines")
    atoms, bonds = integers(lines[3], 2)
    end = 4 + atoms + bonds
    if atoms < 1 or bonds < 0 or lines[end:end+1] != ["M  END"]:
        raise ValueError("check counts and M  END (property blocks unsupported)")
    for line in lines[4:4+atoms]:
        for i in (0, 10, 20):
            if not re.fullmatch(r" *[+-]?[0-9]+(?:\.[0-9]+)?", line[i:i+10]):
                raise ValueError("invalid fixed-width coordinate")
        if not re.fullmatch(r" [A-Z][a-z]? *", line[30:34]):
            raise ValueError("invalid atom coordinates or symbol")
    for line in lines[4+atoms:end]:
        a, b, kind = integers(line, 3)
        if a == b or not (1 <= a <= atoms and 1 <= b <= atoms and 1 <= kind <= 4):
            raise ValueError("invalid bond indices or unsupported bond type")
    fields = []
    i = end + 1
    while i < len(lines):
        header = lines[i]
        i += 1
        if not header:
            continue
        match = re.fullmatch(r"> *<([^<>]+)>.*", header)
        if not sdf or not match or not match[1].strip():
            raise ValueError("unexpected content after M  END")
        start = i
        while i < len(lines) and lines[i]:
            if lines[i].startswith(">"):
                raise ValueError("separate data fields with a blank line")
            i += 1
        fields.append(dict(header=header, name=match[1], value="\n".join(lines[start:i])))
    return dict(title=lines[0], atoms=atoms, bonds=bonds, fields=fields)


def check_suffix(suffix):
    if suffix not in (".mol", ".sdf"):
        raise ValueError("choose a .mol or .sdf file")


def records_from_bytes(raw, suffix):
    check_suffix(suffix)
    lines = [line.removesuffix("\n") for line in StringIO(raw.decode("utf-8-sig"), newline=None)]
    sdf = suffix == ".sdf"
    ends = [i for i, line in enumerate(lines) if line == "$$$$"]
    if sdf and (not ends or ends[-1] != len(lines)-1):
        raise ValueError("terminate each SDF record with $$$$")
    records = []
    start = 0
    for number, end in enumerate(ends if sdf else [len(lines)], 1):
        try:
            data = parse_record(lines[start:end], sdf)
        except ValueError as exc:
            raise ValueError(f"record {number}: check V2000 formatting ({exc})") from exc
        records.append(dict(id=number, first_line=start+1, last_line=end, **data))
        start = end + 1
    return records


def inspect(path):
    suffix = path.suffix.lower()
    check_suffix(suffix)
    raw = path.read_bytes()
    return raw, records_from_bytes(raw, suffix)
