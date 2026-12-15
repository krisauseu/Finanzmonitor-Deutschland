"""Destatis, kassenmäßige Steuern sowie BMF-Haushalt. Alle Beträge intern in Mio. Euro."""

import json
import re
from collections import defaultdict
from datetime import datetime
from urllib.parse import urljoin

from lxml import etree

from .core import Source, equal, norm, number, require
from .helpers import MONTHS, german_date, month, row_named, unique, workbook

DE = "https://www.destatis.de/DE/Themen/"
REFERENCE = (
    DE
    + "Wirtschaft/Volkswirtschaftliche-Gesamtrechnungen-Inlandsprodukt/Tabellen/eu-stabilitaetspakt-defizit-staat.html"
)
STATES = DE + "Staat/Oeffentliche-Finanzen/Schulden-Finanzvermoegen/_inhalt.html"
BMF = "https://www.bundesfinanzministerium.de/"
TAXES = (
    BMF
    + "Content/DE/Standardartikel/Themen/Steuern/Steuerschaetzungen_und_Steuereinnahmen/1-kassenmaessige-steuereinnahmen-nach-steuerarten-und-gebietskoerperschaften.html"
)
FINANCES = BMF + "Datenportal/Daten/offene-daten/haushalt-oeffentliche-finanzen/"
U = {
    "u7": "U7-Entwicklung-des-Bundeshaushalts/U7-Entwicklung-des-Bundeshaushalts.html",
    "u8": "U8-Entwicklung-der-Bundesaufgaben-nach-Aufgabenbereichen/U8-Entwicklung-der-Bundesaufgaben-nach-Aufgabenbereichen.html",
    "u9": "U9-Entwicklung-Ausgaben-nach-oekonomischen-Arten/U9-Entwicklung-der-Ausgaben-oekonomischen-Arten.html",
    "u10": "U10-Entwicklung-der-Einnahmen-des-Bundes/U10-Entwicklung-der-Einnahmen-des-Bundes.html",
}
BUDGET = "https://www.bundeshaushalt.de/"
PORTAL = BUDGET + "DE/Download-Portal/download-portal.html"


def destatis(fetch):
    doc = fetch.page(REFERENCE, index=False)
    table = unique(
        t for t in doc.select("table") if "Finanzierungssaldo" in t.get_text()
    )
    require(
        "Milliarden Euro" in norm(table.get_text(" ", strip=True)),
        "Keine Milliarden Euro",
    )
    tr = [
        [norm(c.get_text(" ", strip=True)) for c in r.select("th,td")]
        for r in table.select("tr")
    ]
    years = tr[0][1:]
    require(
        len(years) >= 2 and all(re.fullmatch("20[0-9]{2}", y) for y in years),
        "Keine Jahresreihe",
    )
    rows = []
    for n, year in enumerate(years, 1):

        def read(name, n=n):
            raw = unique(r[n] for r in tr if r and r[0] == name)
            require(re.fullmatch(r"-?[\d ]+,\d\d", raw), "Dezimalformat")
            return round(float(raw.replace(" ", "").replace(",", ".")) * 1000)

        row = {
            "year": int(year),
            "income": read("Einnahmen"),
            "expenses": read("Ausgaben"),
            "balance": read("Finanzierungssaldo"),
            "taxes": read("Steuern"),
            "contributions": read("Sozialbeiträge"),
        }
        equal(row["income"] - row["expenses"], row["balance"], 11)
        rows.append(row)
    text = norm(doc.select_one("main").get_text(" ", strip=True))
    updated = german_date(text.rsplit("Stand", 1)[-1])
    return Source(
        "Destatis",
        "Defizitverfahren",
        "VGR · Defizittabelle",
        REFERENCE,
        years[-1],
        updated,
        "Amtlicher Kontrollwert",
        "Milliarden Euro × 1.000. Unabhängiger Abgleich der gerundeten Jahresaggregate mit Eurostat, kein Ersatz einzelner Positionen.",
        rows,
    )


LANDS = [
    "Schleswig-Holstein",
    "Hamburg",
    "Niedersachsen",
    "Bremen",
    "Nordrhein-Westfalen",
    "Hessen",
    "Rheinland-Pfalz",
    "Baden-Württemberg",
    "Bayern",
    "Saarland",
    "Berlin",
    "Brandenburg",
    "Mecklenburg-Vorpommern",
    "Sachsen",
    "Sachsen-Anhalt",
    "Thüringen",
]


def states(fetch):
    links = []
    for text, url in fetch.links(STATES):
        m = re.search(
            r"Vierteljährliche Schulden des Öffentlichen Gesamthaushalts - ([1-4])\. Vierteljahr (\d{4})",
            text,
        )
        if m and ".xlsx" in url:
            links.append((int(m[2]), int(m[1]), url))
    year, q, url = max(links)
    book = workbook(fetch.retrieve(url))
    title = [norm(r[0]) for r in book["Titel"].values]
    require(f"{q}. Quartal {year}" in title, "Quartal des Berichts")
    updated = german_date(unique(t for t in title if "Erschienen am" in t))
    rows = list(book["71311-03"].values)
    require("Länder und Gemeinden" in norm(rows[1][0]), "Falsche Haushaltsebene")
    positions = {norm(v): i for i, v in enumerate(rows[2]) if v}
    cols = [positions[name] for name in ["Insgesamt"] + LANDS]
    for i in cols:
        require(
            norm(rows[5][i]) == "Millionen EUR"
            and "nicht-öffentlichen Bereich insgesamt" in norm(rows[3][i])
            and "EUR je Einwohner" in norm(rows[3][i + 5]),
            "Spalten in 71311-03",
        )
    points = []
    for row in rows:
        day = row[0]
        if not isinstance(day, datetime) or day.year < 2016:
            continue
        figures = []
        for i, col in enumerate(cols):
            amount = number(row[col])
            per_head = number(row[col + 5])
            require(
                0 < amount < 3000000 and 0 < per_head < 150000, "Länderwert ungültig"
            )
            figures.append(
                {
                    "id": str(i).zfill(2),
                    "name": LANDS[i - 1] if i else "Insgesamt",
                    "amount": round(amount, 6),
                    "perHead": round(per_head, 4),
                }
            )
        equal(figures[0]["amount"], sum(x["amount"] for x in figures[1:]), 0.5)
        points.append(
            {"date": day.date().isoformat(), "total": figures[0], "states": figures[1:]}
        )
    require(
        points[-1]["date"][:7] == f"{year}-{q * 3:02}", "Stichtag stimmt nicht überein"
    )
    require(
        all(
            int(p["date"][:4]) * 4 + int(p["date"][5:7]) // 3 == 2016 * 4 + idx + 1
            for idx, p in enumerate(points)
        ),
        "Lückenhafte Länderzeitreihe",
    )
    return Source(
        "Destatis",
        "Länder und Gemeinden",
        "71311-03",
        STATES,
        points[-1]["date"],
        updated,
        "Vorläufig",
        "Schulden beim nicht-öffentlichen Bereich, Land einschließlich Gemeinden und Gemeindeverbänden. Mio. Euro und amtliche Euro je Einwohner ab 2016, dem Beginn der aktuellen Abgrenzung.",
        points,
    )


def taxes(fetch):
    offers = []
    for text, url in fetch.links(TAXES):
        m = re.match(r"^(\w+) (20\d\d) \[xlsx", text)
        if m and m[1] in MONTHS and ".xlsx" in url:
            offers.append((int(m[2]), month(m[1]), url))
    year, mm, url = max(offers)
    book = workbook(fetch.retrieve(url))
    a, b = [list(book[name].values) for name in ("1 Steuerarten", "2 Aufteilung")]
    for rows in (a, b):
        require(
            "ohne Gemeindesteuern" in norm(rows[2][0])
            and "Tsd. Euro" in norm(rows[2][0]),
            "Abdeckung der Steuerstatistik",
        )
        require(
            rows[3][5] == MONTHS[mm - 1]
            and [int(rows[4][i]) for i in (5, 6, 8, 9)] == [year, year - 1] * 2,
            "Steuerzeitraum",
        )
        require(MONTHS[mm - 1] in norm(rows[3][8]), "Jahresfortschritt")

    def series(row):
        return {
            key: round(number(row[i]) / 1000, 9)
            for key, i in [
                ("month", 5),
                ("previous", 6),
                ("ytd", 8),
                ("previousYtd", 9),
            ]
        }

    total = series(row_named(a, "Steuern insgesamt ohne Gemeindesteuern", 1))
    tax_types = []
    for row in a[5:]:
        # Nur die Ebene der Steuerarten. Die beiden Umsatzsteuer-Unterpositionen nicht zusätzlich zählen.
        if norm(row[2]) and row[3] is None:
            tax_types.append({"name": norm(row[2]), **series(row)})
    require(
        {
            "Lohnsteuer",
            "Steuern vom Umsatz",
            "Körperschaftsteuer",
            "veranlagte Einkommensteuer",
        }
        <= {t["name"] for t in tax_types},
        "Steuerarten unvollständig",
    )
    levels = [
        {"name": name, **series(row_named(b, label, col))}
        for name, label, col in [
            ("Bund", "Steuereinnahmen des Bundes nach BEZ", 1),
            ("Länder", "Steuereinnahmen der Länder nach BEZ", 1),
            ("Gemeinden", "Gemeindeanteil an den gemeinschaftlichen Steuern", 2),
            ("EU", "Eigenmittel insgesamt", 1),
        ]
    ]
    for k in total:
        require(
            total[k] > 0 and min(t[k] for t in levels) >= 0,
            "Ungültige Steuerverteilung",
        )
        equal(sum(t[k] for t in tax_types), total[k], 0.01)
        equal(sum(t[k] for t in levels), total[k], 0.01)
    return Source(
        "BMF",
        "Kassenmäßige Steuereinnahmen",
        "Steuern · Übersichten 1 und 2",
        TAXES,
        f"{year}-{mm:02}",
        german_date(a[0][9]),
        "Kassen-Ist",
        "Tausend Euro ÷ 1.000. Ohne reine Gemeindesteuern. Steuerarten vor und Verteilung nach Bundesergänzungszuweisungen sind zwei Sichtweisen auf denselben Betrag. Die kumulierten Werte stammen direkt aus der Datei.",
        {
            "year": year,
            "month": mm,
            "types": tax_types,
            "levels": levels,
            "total": total,
        },
    )


TASKS = [
    ("Allgemeine Dienste", "Allgemeine Dienste"),
    ("Bildung, Wissenschaft", "Bildung, Forschung & Kultur"),
    ("Soziale Sicherung, Familie", "Soziales, Familie & Arbeit"),
    ("Gesundheit, Umwelt", "Gesundheit, Umwelt & Sport"),
    ("Wohnungswesen, Städtebau", "Wohnen & Städtebau"),
    ("Ernährung, Landwirtschaft", "Ernährung & Landwirtschaft"),
    ("Energie- und Wasserwirtschaft", "Energie & Wirtschaft"),
    ("Verkehrs- und Nachrichtenwesen", "Verkehr & Kommunikation"),
    ("Allgemeine Finanzwirtschaft", "Allgemeine Finanzwirtschaft"),
]


def federal(fetch):
    tables = {}
    timestamps = []
    for k, path in U.items():
        doc = fetch.page(FINANCES + path)
        text = norm(doc.select_one("main").get_text(" ", strip=True))
        timestamps.append(german_date(text.split("Aktualisiert:", 1)[1]))
        url = unique(
            urljoin(FINANCES + path, a["href"])
            for a in doc.select("a[href]")
            if ".xlsx" in a["href"].lower()
        )
        rows = list(workbook(fetch.retrieve(url))["Aktuelle_Tabelle"].values)
        if k != "u7":
            require(
                norm(rows[1][1]) == "Ist"
                and norm(rows[1][3]) == "Soll"
                and "Entwicklung" in norm(rows[1][5]),
                "Ist/Soll Spalten",
            )
            require(
                all("Mio. Euro" in norm(rows[3][j]) for j in [1, 3, 5]),
                "Mio. Euro erwartet",
            )
        tables[k] = rows
    u7, u8, u9, u10 = tables.values()
    year = int(u8[2][3])
    prior = int(u8[2][1])
    mm = month(norm(u8[2][6]).split()[0])
    require(
        prior == year - 1
        and f"Soll {year}" == norm(u7[1][2])
        and f"Ist {prior}" == norm(u7[1][1])
        and f"{MONTHS[mm - 1]} {year}" in norm(u7[1][3]),
        "Monat der Übersicht",
    )
    for rows in (u8, u9, u10):
        require(
            [norm(rows[2][j]) for j in [1, 3, 5, 6]]
            == [
                str(prior),
                str(year),
                f"{MONTHS[mm - 1]} {prior}",
                f"{MONTHS[mm - 1]} {year}",
            ],
            "Gemischter BMF-Stand",
        )
    data = {"year": year, "month": mm}
    for key, col, overview in [
        ("prior", 1, 1),
        ("budget", 3, 2),
        ("ytd", 6, 3),
        ("previousYtd", 5, None),
    ]:

        def read(table, name, col=col):
            return number(row_named(table, name)[col])

        tasks = [{"name": label, "value": read(u8, search)} for search, label in TASKS]
        expenses = read(u8, "Ausgaben insgesamt")
        income = read(u10, "Einnahmen insgesamt")
        require(expenses > 0 and income > 0, "Ungültige BMF-Summe")
        equal(expenses, sum(t["value"] for t in tasks), 1)
        equal(expenses, read(u9, "Ausgaben insgesamt"), 1)
        balance = income - expenses
        if overview:
            equal(
                expenses,
                number(row_named(u7, "Ausgaben (Mrd. Euro)")[overview]) * 1000,
                60,
            )
            equal(
                income,
                number(row_named(u7, "Einnahmen (Mrd. Euro)")[overview]) * 1000,
                60,
            )
            equal(
                balance,
                number(row_named(u7, "Finanzierungssaldo (Mrd. Euro)")[overview])
                * 1000,
                110,
            )
        data[key] = {
            "expenses": expenses,
            "income": income,
            "balance": round(balance, 6),
            "tasks": tasks,
            "taxes": read(u10, "I. Steuern"),
            "interest": read(u9, "Zinsausgaben"),
            "investments": read(u9, "Investive Ausgaben"),
            "defence": read(u8, "Verteidigung"),
        }
    return Source(
        "BMF",
        "Vollzug des Bundeshaushalts",
        "U7–U10",
        FINANCES + U["u7"],
        f"{year}-{mm:02}",
        max(timestamps),
        "Ist und Soll",
        "Kernhaushalt, Mio. Euro. Aufgaben U8, Investitionen und Zinsen U9, Einnahmen U10. Saldo aus Einnahmen minus Ausgaben. Abgleich mit der auf 0,1 Mrd. gerundeten U7. Vollzug kumuliert ab Januar, Soll für das Gesamtjahr.",
        data,
    )


def parse_plan(blob, year, kind):
    require(b"<!DOCTYPE" not in blob.upper(), "DTD nicht zulässig")
    root = etree.fromstring(
        blob,
        parser=etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False),
    )
    require(
        root.tag == "haushalt" and root.get("jahr") == str(year),
        "Jahr des Haushaltsplans",
    )
    plans = []
    for plan in root.findall("einzelplan"):
        total = 0
        # Nur Kernhaushalt. Wirtschaftspläne in Anlagen bzw. 9x-Kapiteln sind eigene Rechnungen.
        for chapter in plan.findall("kapitel"):
            if int(chapter.get("nr")[-2:]) >= 90:
                continue
            for item in chapter.findall("ausgaben//titel"):
                # Tilgung am Kreditmarkt, Rücklagen und haushaltstechnische Verrechnungen.
                if item.get("nr")[:2] in ("59", "91", "98"):
                    continue
                v = item.find("ist" if kind == "actual" else "soll").get("wert")
                if kind == "actual":
                    require(re.fullmatch(r"[\d.]+,\d\d-?", v), "Ist in Euro erwartet")
                    total += int(v.rstrip("-").replace(".", "").replace(",", "")) * (
                        -1 if v.endswith("-") else 1
                    )
                else:
                    require(re.fullmatch(r"-?\d+", v), "Soll in Tsd. Euro erwartet")
                    total += int(v)
        plans.append(
            {
                "id": plan.get("nr"),
                "name": norm(plan.findtext("text")),
                "value": total / (100000000 if kind == "actual" else 1000),
            }
        )
    require(
        len(plans) > 15 and len({p["id"] for p in plans}) == len(plans),
        "Einzelpläne unvollständig",
    )
    amount = sum(p["value"] for p in plans)
    require(300000 < amount < 1200000, "Haushaltsvolumen prüfen")
    return {"year": year, "kind": kind, "total": round(amount, 6), "plans": plans}


def ministries(fetch):
    # Derselbe öffentliche Dateikatalog, den das Download-Portal verlinkt.
    page = fetch.page(PORTAL)
    base = page.select_one("#restapi")["data-js-url"]
    require(base.startswith(BUDGET), "Unbekannter Downloadkatalog")
    catalog = json.loads(fetch.retrieve(base + "dataportalConfig", index=True))
    years = defaultdict(list)
    for entry in catalog:
        y = entry["year"]
        for c in entry["categories"]:
            if c.get("filter") == "hh":
                for kind, pattern in (
                    ("actual", f"ist_{y}"),
                    ("target", f"soll_{y}"),
                    ("draft", f"soll_{y}_e"),
                ):
                    if c["value"] == pattern:
                        years[kind].append((y, pattern))
    chosen = [max(years[k]) for k in ("actual", "target")]
    if years["draft"] and max(years["draft"])[0] > chosen[1][0]:
        chosen.append(max(years["draft"]))
    reports = []
    for (year, category), kind in zip(chosen, ["actual", "target", "draft"]):
        listing = json.loads(
            fetch.retrieve(base + "dataportal?year=" + str(year), index=True)
        )
        file = unique(
            f for f in listing if f["fileExt"] == "xml" and f["category"] == category
        )
        require(f"/static/daten/{year}/" in file["path"], "Unerwartete Haushaltsdatei")
        url = urljoin(BUDGET, file["path"])
        report = parse_plan(fetch.retrieve(url), year, kind)
        # Entwurf und verabschiedeter Plan sind unterschiedliche Stände.
        require(("/draft/" in url) == (kind == "draft"), "Entwurfsstand unklar")
        reports.append(report)
    return Source(
        "BMF",
        "Bundesministerien und Einzelpläne",
        "Bundeshaushalt · XML",
        PORTAL,
        str(max(years["target"])[0]),
        None,
        "Ist, Soll und ggf. Entwurf",
        "Eigene Aggregation der Ausgabetitel des Kernhaushalts. Ist in Euro, Soll und Entwurf in Tausend Euro. Ohne Wirtschaftspläne der Sondervermögen, Tilgung am Kreditmarkt, Rücklagen und Verrechnungen. Verbindlich sind die offiziellen Haushaltsdokumente.",
        reports,
    )
