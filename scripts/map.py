"""BKG VG2500 31.12.2025 → vereinfachte SVG-Pfade, Bezugsjahr 2026.
Einmalige Reproduktion: pip install pyshp==3.2.0 shapely==2.2.0
Datenquellen, Lizenz und Änderungen in docs/BETRIEB.md und direkt an der Karte.
"""

import hashlib
import io
import json
import urllib.request
from pathlib import Path
from zipfile import ZipFile

import shapefile
from shapely import coverage_is_valid, coverage_simplify, geometry
from shapely.ops import polylabel, unary_union

URL = "https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/2025/vg2500_12-31.utm32s.shape.zip"
digest = "2782060b2e518fc60cce2f8b1201334cd783d3225e6c7552655aa0b33b056d05"
with urllib.request.urlopen(URL, timeout=45) as response:
    raw = response.read()
if hashlib.sha256(raw).hexdigest() != digest:
    raise ValueError("Neue Kartenversion. Lizenz, Stand und Geometrien prüfen.")
archive = ZipFile(io.BytesIO(raw))
sf = shapefile.Reader(
    **{
        suffix: io.BytesIO(archive.read("vg2500/VG2500_LAN." + suffix))
        for suffix in ["shp", "shx", "dbf"]
    }
)
features = [s for s in sf.iterShapeRecords() if s.record["GF"] == 9]
shapes = [geometry.shape(s.shape.__geo_interface__) for s in features]
if len(shapes) != 16 or not coverage_is_valid(shapes):
    raise ValueError("Topologie ungültig")
x0, y0, x1, y1 = unary_union(shapes).bounds
scale = 620 / (y1 - y0)


def coord(x, y):
    return [round(10 + (x - x0) * scale, 1), round(10 + (y1 - y) * scale, 1)]


result = []
for feature, s in zip(features, coverage_simplify(shapes, 1200)):
    parts = list(s.geoms) if hasattr(s, "geoms") else [s]
    center = polylabel(max(parts, key=lambda p: p.area), tolerance=100)
    paths = []
    for p in parts:
        for ring in [p.exterior, *p.interiors]:
            paths.append(
                "M"
                + " ".join(
                    f"{a:g},{b:g}" for a, b in [coord(*p[:2]) for p in ring.coords][:-1]
                )
                + "Z"
            )
    result.append(
        {
            "id": feature.record["AGS"],
            "label": feature.record["LKZ"],
            "path": "".join(paths),
            "center": coord(center.x, center.y),
        }
    )
Path("lib/map.json").write_text(
    json.dumps(
        {"width": round(20 + (x1 - x0) * scale, 1), "height": 640, "regions": result},
        separators=(",", ":"),
    )
    + "\n"
)
