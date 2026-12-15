import io
import re
from datetime import date, datetime
from zipfile import ZipFile

import openpyxl

from .core import norm, require

MONTHS = [
    "Januar",
    "Februar",
    "März",
    "April",
    "Mai",
    "Juni",
    "Juli",
    "August",
    "September",
    "Oktober",
    "November",
    "Dezember",
]


def month(text):
    return MONTHS.index(text.capitalize()) + 1


def german_date(text):
    if isinstance(text, datetime):
        return text.date().isoformat()
    m = re.search(r"(\d{1,2})\.\s*([A-Za-zä]+|\d{1,2})\.?\s*(20\d\d)", text)
    require(m, "Datum fehlt")
    mm = m[2]
    return date(
        int(m[3]), int(mm) if mm.isdigit() else month(mm), int(m[1])
    ).isoformat()


def workbook(blob):
    with ZipFile(io.BytesIO(blob)) as archive:
        require(
            sum(f.file_size for f in archive.infolist()) < 160 * 1024 * 1024,
            "XLSX unerwartet groß",
        )
    return openpyxl.load_workbook(
        io.BytesIO(blob), read_only=True, data_only=True, keep_links=False
    )


def unique(items):
    items = list(items)
    require(len(items) == 1, f"Genau ein Treffer erwartet, gefunden: {len(items)}")
    return items[0]


def row_named(rows, label, col=0):
    return unique(r for r in rows if norm(r[col]).startswith(label))


def decode(blob):
    try:
        return blob.decode("utf-8-sig")
    except UnicodeDecodeError:
        return blob.decode("cp1252")
