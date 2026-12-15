"""BMAS-Matrizen und davon unabhängige Fachstatistiken."""

import csv
import io
import re
from urllib.parse import urljoin

from pypdf import PdfReader

from .core import Source, equal, norm, number, require
from .helpers import MONTHS, decode, german_date, month, row_named, unique, workbook

SOCIAL = "https://www.bmas.de/DE/Service/Statistiken-Open-Data/Sozialbericht-und-Sozialbudget/sozialbericht-und-sozialbudget.html"
DRV = "https://www.deutsche-rentenversicherung.de/SharedDocs/Downloads/DE/Statistiken-und-Berichte/statistikpublikationen/rv_in_zahlen.html"
BMG = "https://www.bundesgesundheitsministerium.de/themen/"
HEALTH = (
    BMG
    + "krankenversicherung/zahlen-und-fakten-zur-krankenversicherung/finanzergebnisse"
)
CARE = BMG + "pflege/pflegeversicherung-zahlen-und-fakten?limit=all"
BA = "https://statistik.arbeitsagentur.de/SiteGlobals/Forms/Suche/Einzelheftsuche/Einzelheftsuche_Formular.html?nn=22588&topic_f=abrechnung-r906iii"

STEMS = [
    "finanzierung-nach-quellen-und-institutionen",
    "leistungen-nach-funktionen-und-institutionen",
    "leistungen-und-finanzierung-nach-arten-und-institutionen",
]
FUNDERS = [
    "Unternehmen",
    "Bund",
    "Länder",
    "Gemeinden",
    "Sozialversicherung",
    "Private Organisationen",
    "Private Haushalte",
    "Übrige Welt",
]
BENEFITS = [
    "Krankheit",
    "Invalidität",
    "Alter",
    "Hinterbliebene",
    "Kinder",
    "Ehegatten",
    "Mutterschaft",
    "Arbeitslosigkeit",
    "Wohnen",
    "Allgemeine Lebenshilfen",
    "Verwaltungsausgaben",
    "Sonstige Ausgaben",
]
INSURERS = [
    "Rentenversicherung",
    "Krankenversicherung",
    "Pflegeversicherung",
    "Unfallversicherung",
    "Arbeitslosenversicherung",
]


def matrix(raw, year, table):
    rows = list(csv.reader(io.StringIO(decode(raw)), delimiter=";"))
    require(
        rows[2][0] == f"Tabelle III-{table}" and rows[4][1] == "Millionen Euro",
        "BMAS-Kopf",
    )
    tag = rows[3][1]
    require(re.fullmatch(str(year) + "[ps]?", tag), "BMAS: falsches Berichtsjahr")
    if table == 3:
        require(rows[6][2:] == ["Insgesamt"] + FUNDERS, "Finanzierungsquellen geändert")
    elif table == 2:
        require(
            rows[6][2:] == ["Insgesamt", "Sozialschutz"] + BENEFITS,
            "Funktionen geändert",
        )
    else:
        require(
            rows[7][9:]
            == [
                "Insgesamt",
                "Sozialbeiträge der Versicherten",
                "Sozialbeiträge der Arbeitgeber",
                "Sozialbeiträge der Arbeitgeber",
                "Sozialbeiträge des Staates",
                "Zuschüsse des Staates",
                "Sonstige Einnahmen",
                "Verrechnungen",
            ],
            "Finanzierungsarten geändert",
        )
    values = {}
    for code, name in [
        ("0", "Sozialbudget insgesamt"),
        ("1", "Sozialversicherungssysteme"),
    ] + [(str(i + 11), n) for i, n in enumerate(INSURERS)]:
        row = unique(r for r in rows if r and r[0] == code)
        require(row[1] == name, "BMAS: Institution geändert")
        # Nur der explizite Tabellenstrich (nichts vorhanden) bedeutet 0. Leere Felder sind Fehler.
        values[code] = [0 if v == "-" else int(v) for v in row[2:]]
        v = values[code]
        if table == 1:
            equal(sum(v[1:7]), v[0], 4)
            equal(sum(v[8:]), v[7], 4)
        else:
            require(v[0] > 0 and min(v) >= 0, "Ungültige BMAS-Flussgröße")
            equal(sum(v[2 if table == 2 else 1 :]), v[0], 5)
    stamp = unique(r[0] for r in rows if r and r[0].startswith("Datenstand")).split()
    return values, tag[4:], f"{stamp[-1]}-{month(stamp[-2]):02}"


def social(fetch):
    index = fetch.page(SOCIAL)
    candidates = []
    for a in index.select("[link],a[href]"):
        ref = a.get("link") or a.get("href", "")
        match = re.search(r"sozialbudget-(20\d\d)\.html", ref)
        if match:
            candidates.append((int(match[1]), urljoin(SOCIAL, ref)))
    latest, url = max(candidates)
    links = fetch.links(url)
    reports = []
    for year in [latest - 1, latest]:
        matrices = []
        for i, stem in enumerate(STEMS):
            csv_url = unique(v for _, v in links if f"/{stem}-im-jahr-{year}.csv" in v)
            matrices.append(matrix(fetch.retrieve(csv_url), year, 3 - i))
        require(
            len({(m[1], m[2]) for m in matrices}) == 1,
            "BMAS: Revisionsstände abweichend",
        )
        funding, output, types = [m[0] for m in matrices]
        flag, updated = matrices[0][1:]
        equal(output["0"][0], types["0"][0], 1)
        equal(funding["0"][0], types["0"][7], 1)
        systems = []
        for i, name in enumerate(INSURERS):
            k = str(11 + i)
            inc, out, detail = funding[k], output[k], types[k]
            # III-1 schließt Verrechnungen ein. III-2/3 für die institutionellen Flüsse verwenden.
            equal(inc[0], detail[7] - detail[14], 2)
            equal(out[0], detail[0] - detail[6], 2)
            systems.append(
                {
                    "name": name,
                    "funding": inc[0],
                    "payments": out[0],
                    "sources": dict(zip(FUNDERS, inc[1:], strict=True)),
                    "functions": dict(zip(BENEFITS, out[2:], strict=True)),
                    "insured": detail[8],
                    "employers": detail[9] + detail[10],
                    "subsidies": detail[12],
                }
            )
        reports.append(
            {
                "year": year,
                "status": {"s": "Schätzung", "p": "Vorläufig", "": "Amtlicher Wert"}[
                    flag
                ],
                "updated": updated,
                "total": output["0"][0],
                "insurance": output["1"][0],
                "funding": funding["1"][0],
                "systems": systems,
                "sources": dict(zip(FUNDERS, funding["1"][1:], strict=True)),
                "functions": dict(zip(BENEFITS, output["1"][2:], strict=True)),
            }
        )
    return Source(
        "BMAS",
        "Sozialbudget",
        "Tabellen III-1 bis III-3",
        url,
        str(latest),
        updated,
        reports[-1]["status"],
        "Millionen Euro. Finanzierung nach Quellen (III-3) und Leistungen nach Funktionen (III-2) je Institution. Beiträge und Zuschüsse separat aus III-1. Die Zeile Sozialversicherungssysteme ist um gegenseitige Zahlungen bereinigt, keine Summe der fünf Zweige. Das Sozialbudget umfasst auch private Leistungen.",
        reports,
    )


def pension(fetch):
    url = unique(u for _, u in fetch.links(DRV) if "/rv_in_zahlen.pdf" in u)
    pdf = PdfReader(io.BytesIO(fetch.retrieve(url)))
    cover = norm(pdf.pages[0].extract_text())
    require("Rentenversicherung in Zahlen" in cover, "Falscher DRV-Bericht")
    stamp = german_date(cover.split("Stand:")[1])
    pages = (norm(page.extract_text()) for page in pdf.pages[:16])
    text = next(
        t
        for t in pages
        if "Faustdaten zur Rentenversicherung" in t and "Einnahmen RV insgesamt" in t
    )
    year = re.search(r"Einnahmen RV insgesamt (20\d\d)", text)[1]
    require(f"Ausgaben RV insgesamt {year}" in text, "DRV-Jahr weicht ab")

    def amount(key):
        hit = re.search(key + r"\s+(\d+,\d\d) Mrd\. Euro", text)
        require(hit, "DRV-Angabe fehlt")
        return int(hit[1].replace(",", "")) * 10

    income = amount("Einnahmen RV insgesamt " + year)
    expenses = amount("Ausgaben RV insgesamt " + year)
    contributions = amount("Beitragseinnahmen")
    pensions = amount("Rentenausgaben")
    require(0 < contributions < income and 0 < pensions < expenses, "DRV-Plausibilität")
    return Source(
        "Deutsche Rentenversicherung",
        "Rentenversicherung in Zahlen",
        "DRV · Faustdaten",
        DRV,
        year,
        stamp,
        "Jahresergebnis",
        "PDF, Abschnitt Faustdaten. Milliarden Euro × 1.000. Rentenausgaben ohne weitere Ausgaben etwa für Rehabilitation oder Krankenversicherungsbeiträge. Eigene Abgrenzung der DRV.",
        {
            "year": int(year),
            "income": income,
            "expenses": expenses,
            "pensions": pensions,
            "contributions": contributions,
        },
    )


def care(fetch):
    files = []
    for _, url in fetch.links(CARE):
        m = re.search(r"/Finanzentwicklung/[^/]+(20\d\d)\.xlsx", url)
        if m:
            files.append((int(m[1]), url))
    year, url = max(files)
    book = workbook(fetch.retrieve(url))
    rows = list(
        unique(s for s in book.worksheets if s.title.endswith(str(year))).values
    )
    require(
        "soziale" in norm(rows[0][0])
        and "Pflegeversicherung" in norm(rows[0][0])
        and "Ist-Ergebnisse" in rows[1][0],
        "BMG: Pflege",
    )
    col = rows[3].index(year)
    require("Mrd. €" in rows[5][col], "Einheit Pflege")

    def amt(key):
        return round(number(row_named(rows, key)[col]) * 1000, 6)

    income = amt("Einnahmen insgesamt")
    expense = amt("Ausgaben insgesamt")
    contributions = amt("Beitragseinnahmen")
    services = amt("Leistungsausgaben")
    require(
        income >= contributions > 0 and expense >= services > 0,
        "BMG-Pflege Plausibilität",
    )
    return Source(
        "BMG",
        "Soziale Pflegeversicherung",
        "SPV · Finanzentwicklung",
        CARE,
        str(year),
        None,
        "Ist",
        "Ist-Ergebnisse ohne Rechnungsabgrenzung. Milliarden Euro × 1.000. Der Pflegevorsorgefonds ist gesondert nachgewiesen.",
        {
            "year": year,
            "income": income,
            "expenses": expense,
            "services": services,
            "contributions": contributions,
        },
    )


def health(fetch):
    offers = []
    for text, url in fetch.links(HEALTH):
        m = re.match(r"1\.(?:\s*[-–]\s*([2-4])\.)?\s*Quartal (20\d\d)", text)
        if m and ".xlsx" in url and "KV45" in url.upper():
            offers.append((int(m[2]), int(m[1] or 1), url))
    year, q, url = max(offers)
    rows = list(workbook(fetch.retrieve(url))["Volumen"].values)
    require(
        "KV 45" in rows[0][0] and f"{q}. Quartal {year}" in rows[0][0], "KV45-Periode"
    )
    col = rows[1].index("BUND")

    def read(label):
        return number(row_named(rows, label)[col]) / 1e6

    value = row_named(rows, "Kontenklasse 4/5 insgesamt")
    require(str(value[1]) == "05999" and "€" in value[2], "KV45-Konten")
    expenses = read("Ausgaben insgesamt")
    services = read("Kontenklasse 4/5 insgesamt")
    income = read("Einnahmen insgesamt")
    require(0 < services < expenses and income > 0, "KV45-Plausibilität")
    return Source(
        "BMG",
        "Gesetzliche Krankenversicherung",
        "KV45 · Volumen",
        HEALTH,
        f"{year}-Q{q}",
        None,
        "Vorläufig",
        "Kumulierte Rechnungsergebnisse der Krankenkassen ab Januar. Spalte BUND, Euro ÷ 1.000.000. Der Gesundheitsfonds (BAS) wird nicht hinzuaddiert.",
        {
            "year": year,
            "quarter": q,
            "income": income,
            "expenses": expenses,
            "services": services,
        },
    )


def labour(fetch):
    offers = []
    for _, url in fetch.links(BA):
        m = re.search(r"r906iii-d-0-(20\d{4})-xlsx\.xlsx", url)
        if m:
            offers.append((m[1], url))
    period, url = max(offers)
    year, mm = int(period[:4]), int(period[-2:])
    book = workbook(fetch.retrieve(url))
    rows = list(unique(s for s in book.worksheets if "Bildsch" in s.title).values)
    require(
        "Beitragshaushalt SGB III" in rows[3][0]
        and "in Euro (Einnahmen werden mit negativen Vorzeichen" in rows[4][0]
        and norm(rows[5][0]) == "Deutschland"
        and f"{MONTHS[mm - 1]} {year}" in rows[6][0],
        "BA-Einheit und Zeitraum",
    )
    col = unique(
        i
        for i, v in enumerate(rows[10])
        if norm(v).replace("-", "") == "Jahresfortschrittswert"
    )
    income = -number(row_named(rows, "Einnahmen")[col]) / 1e6
    expenses = number(unique(r for r in rows if norm(r[0]) == "Ausgaben")[col]) / 1e6
    equal(expenses - income, row_named(rows, "Finanzierungssaldo")[col] / 1e6, 0.001)
    contributions = -number(row_named(rows, "Beiträge")[col]) / 1e6
    require(0 < contributions < income and expenses > 0, "BA-Plausibilität")
    return Source(
        "Bundesagentur für Arbeit",
        "Beitragshaushalt SGB III",
        "BA · R906 III",
        BA,
        f"{year}-{mm:02}",
        german_date(row_named(rows, "Finanzsystem der BA")[1]),
        "Verwaltungsdaten",
        "Finanzsystem der BA, keine amtliche Statistik. Kumulierte Ist-Ergebnisse ab Januar, Einnahmen mit umgekehrtem Buchungsvorzeichen. Euro ÷ 1.000.000.",
        {
            "year": year,
            "month": mm,
            "income": income,
            "expenses": expenses,
            "contributions": contributions,
        },
    )
