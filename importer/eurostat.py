"""JSON-stat 2.0. Alle monetären Werte sind Mio. EUR, keine impliziten Positionsannahmen."""

import itertools
import json
import re
from urllib.parse import urlencode

from .core import Source, equal, number, require

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
MAIN_ITEMS = [
    "TR",
    "TE",
    "B9",
    "D2REC",
    "D5REC",
    "D91REC",
    "D61REC",
    "D62PAY",
    "D632PAY",
    "D1PAY",
    "P2",
    "P5",
    "D41PAY",
]


class Cube:
    def __init__(self, j):
        require(
            j["version"] == "2.0" and j["class"] == "dataset", "JSON-stat 2.0 erwartet"
        )
        self.j = j
        self.axes = {}
        for dim, size in zip(j["id"], j["size"], strict=True):
            raw = j["dimension"][dim]["category"]["index"]
            axis = raw if isinstance(raw, dict) else {k: i for i, k in enumerate(raw)}
            require(sorted(axis.values()) == list(range(size)), f"Achse {dim} ungültig")
            self.axes[dim] = axis
        require(len(self.axes) == len(j["id"]), "Doppelte Dimension")
        self.updated = j["updated"][:10]
        self.flags = set()

    def labels(self, dim):
        return self.j["dimension"][dim]["category"]["label"]

    def get(self, **params):
        require(not params.keys() - self.axes.keys(), "Unbekannte Dimension")
        idx = 0
        for dim, axis in self.axes.items():
            require(dim in params or len(axis) == 1, f"Mehrdeutige Dimension {dim}")
            code = params.get(dim, next(iter(axis)))
            require(code in axis, f"Dimension {dim}: {code} fehlt")
            idx = idx * len(axis) + axis[code]

        def at(key):
            entries = self.j.get(key, {})
            return entries[idx] if isinstance(entries, list) else entries.get(str(idx))

        flag = at("status")
        if flag:
            self.flags.update(str(flag).split())
        return number(at("value"))

    def periods(self, first):
        keys = sorted(t for t in self.axes["time"] if t >= first)
        require(keys and keys[0] == first, "Beginn der Reihe fehlt")
        for a, b in itertools.pairwise(keys):
            if "-Q" in a:
                y, q = int(a[:4]), int(a[-1])
                expected = f"{y + int(q == 4)}-Q{q % 4 + 1}"
            else:
                expected = str(int(a) + 1)
            require(b == expected, "Zeitreihe lückenhaft")
        for key in keys:
            self.flags.clear()
            yield key

    def status(self):
        return " ".join(sorted(self.flags))


def load(fetch, code, first, **filters):
    query = urlencode({"lang": "DE", "geo": "DE", **filters, "sinceTimePeriod": first})
    cube = Cube(json.loads(fetch.retrieve(BASE + code + "?" + query)))
    for key, value in dict(
        geo="DE", freq="Q" if "-Q" in first else "A", **filters
    ).items():
        require(
            set(cube.axes[key]) == {value}, f"{key} stimmt nicht mit Filter überein"
        )
    return cube


def result(cube, code, title, period, method, rows):
    require(len(rows) >= 3, "Zeitreihe zu kurz")
    flags = rows[-1]["flags"].split()
    status = " · ".join(
        cube.j.get("extension", {}).get("status", {}).get("label", {}).get(s, s)
        for s in flags
    )
    return Source(
        "Eurostat",
        title,
        code,
        "https://ec.europa.eu/eurostat/databrowser/product/page/" + code,
        period,
        cube.updated,
        status.capitalize() or "Amtlicher Wert",
        method,
        rows,
    )


def national(fetch):
    code = "gov_10a_main"
    cube = load(fetch, code, "1995", unit="MIO_EUR")
    rows = []
    for year in cube.periods("1995"):

        def sector_values(sector, fields, year=year):
            row = {i: cube.get(sector=sector, na_item=i, time=year) for i in fields}
            equal(row["TR"] - row["TE"], row["B9"], 1)
            require(row["TE"] > 0 and row["TR"] > 0, "Negatives Aggregat")
            return row

        values = sector_values("S13", MAIN_ITEMS)
        require(
            all(v >= 0 for key, v in values.items() if key != "B9"),
            "Negative Brutto-Position",
        )
        sub = {
            code: sector_values(code, ["TR", "TE", "B9"])
            for code in ("S1311", "S1312", "S1313", "S1314")
        }
        equal(sum(row["B9"] for row in sub.values()), values["B9"], 2)
        require(
            500000 < values["TE"] < 10000000
            and values["TR"] > values["D2REC"] + values["D5REC"] + values["D61REC"],
            "Einheit prüfen",
        )
        require(
            values["TE"]
            > sum(values[k] for k in ("D62PAY", "D632PAY", "D1PAY", "P2", "P5")),
            "Unplausible Ausgabenanteile",
        )
        rows.append(
            {"year": int(year), **values, "sectors": sub, "flags": cube.status()}
        )
    return result(
        cube,
        code,
        "Gesamtstaat und Teilsektoren",
        year,
        "ESVG 2010 · S.13 · Mio. Euro. Einnahmen TR, Ausgaben TE, Saldo B.9. Steuern wie in der Destatis-Defizittabelle D.2 + D.5, vermögenswirksame Steuern D.91 in den übrigen Einnahmen. Die Teilsektoren enthalten gegenseitige Transfers.",
        rows,
    )


def functions(fetch):
    code = "gov_10a_exp"
    cube = load(fetch, code, "2000", unit="MIO_EUR", sector="S13", na_item="TE")
    rows = []
    for year in cube.periods("2000"):
        # Die Zeitachse enthält auch Jahre, für die DE noch keinen Wert meldet.
        try:
            total = cube.get(cofog99="TOTAL", time=year)
        except ValueError:
            if year == max(cube.axes["time"]) and rows:
                break
            raise
        groups = []
        labels = cube.labels("cofog99")
        for n in range(1, 11):
            k = f"GF{n:02}"
            value = cube.get(cofog99=k, time=year)
            subs = [
                {"code": s, "name": labels[s], "value": cube.get(cofog99=s, time=year)}
                for s in sorted(labels)
                if re.fullmatch(k + r"\d\d", s)
            ]
            require(value >= 0 and subs, "Ungültige COFOG-Gruppe")
            equal(value, sum(x["value"] for x in subs), 3)
            groups.append({"code": k, "name": labels[k], "value": value, "items": subs})
        require(total > 500000, "Ungültige COFOG-Summe")
        equal(total, sum(x["value"] for x in groups), 5)
        rows.append(
            {
                "year": int(year),
                "total": total,
                "groups": groups,
                "flags": cube.status(),
            }
        )
    return result(
        cube,
        code,
        "Aufgaben des Staates (COFOG)",
        str(rows[-1]["year"]),
        "S.13 · TE · Mio. Euro. Zehn Funktionen GF01 bis GF10, jeweils mit Untergruppen. Nenner ist TOTAL aus derselben Tabelle. Andere Revisionen der VGR können abweichen.",
        rows,
    )


def quarterly(fetch, debt=False):
    code = "gov_10q_ggdebt" if debt else "gov_10q_ggnfa"
    first = "2000-Q1" if debt else "2020-Q1"
    cube = load(
        fetch,
        code,
        first,
        unit="MIO_EUR",
        sector="S13",
        **({} if debt else {"s_adj": "NSA"}),
    )
    rows = []
    for period in cube.periods(first):
        row = {
            k: cube.get(na_item=k, time=period)
            for k in (["GD", "F2", "F3", "F4"] if debt else ["TR", "TE", "B9"])
        }
        if debt:
            equal(row["GD"], row["F2"] + row["F3"] + row["F4"], 1)
            require(
                min(row.values()) >= 0 and row["GD"] > 500000, "Schuldenstand ungültig"
            )
        else:
            require(row["TR"] > 0 and row["TE"] > 0, "Ungültige Quartalssumme")
            equal(row["TR"] - row["TE"], row["B9"], 1)
        rows.append({"period": period, **row, "flags": cube.status()})
    return result(
        cube,
        code,
        "Maastricht-Schulden" if debt else "Quartalskonten des Staates",
        period,
        "S.13 · Mio. Euro. "
        + (
            "Konsolidierter Bruttoschuldenstand GD zum Quartalsende. Bargeld und Einlagen F.2, Schuldverschreibungen F.3 und Kredite F.4."
            if debt
            else "Unbereinigte Quartale (NSA) mit Einnahmen TR, Ausgaben TE und Finanzierungssaldo B.9."
        ),
        rows,
    )


def economy(fetch):
    code = "nama_10_gdp"
    cube = load(fetch, code, "1995", na_item="B1GQ")
    rows = []
    for t in cube.periods("1995"):
        gdp = cube.get(unit="CP_MEUR", time=t)
        deflator = cube.get(unit="PD20_EUR", time=t)
        require(gdp > 500000 and deflator > 0, "BIP oder Deflator ungültig")
        if t == "2020":
            equal(deflator, 100, 0.01)
        rows.append(
            {"year": int(t), "gdp": gdp, "deflator": deflator, "flags": cube.status()}
        )
    return result(
        cube,
        code,
        "BIP und Preisentwicklung",
        t,
        "B.1*g in laufenden Preisen (CP_MEUR, Mio. Euro) und impliziter BIP-Deflator PD20_EUR, 2020 = 100. Reale Beträge sind eigene Umrechnungen.",
        rows,
    )


def population(fetch):
    code = "demo_pjan"
    cube = load(fetch, code, "1995", sex="T", age="TOTAL", unit="NR")
    rows = []
    for t in cube.periods("1995"):
        people = cube.get(time=t)
        require(60000000 < people < 120000000, "Bevölkerung ungültig")
        rows.append({"year": int(t), "people": people, "flags": cube.status()})
    return result(
        cube,
        code,
        "Bevölkerung am 1. Januar",
        t,
        "Alle Personen in Deutschland am Jahresanfang, Einheit Personen. Zeitreihenbrüche bei Zensusrevisionen beachten.",
        rows,
    )
