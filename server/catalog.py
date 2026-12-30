"""Read-only, bilingual sample catalog. Run with python3 server/catalog.py."""
import json
import math
import sqlite3
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, parse_qs

PREFIX = "/api/voice-table/"
LANGUAGES = {
    "ru": {
        "titles": ["Парк", "Река", "Лес", "Сад", "Озеро", "Солнце"],
        "columns": [
            dict(id="name", label="ЖК", example="Парк", type="text", searchable=True, sortable=True),
            dict(id="district", label="Район", example="в центре", type="enum", sortable=True,
                 values={"Центр": ["центре", "центральный"], "Север": ["севере"], "Юг": ["юге"]}),
            dict(id="area", label="Площадь", sortLabel="площади", filterLabel="с площадью", aliases=["площадью"], type="number", sortable=True,
                 min=20, max=120, units={"м²": 1, "метров": 1}),
            dict(id="price", label="Цена", sortLabel="цене", filterLabel="с ценой", aliases=["ценой"], type="number", sortable=True,
                 min=2000000, max=14000000, units={"млн": 1000000, "миллионов": 1000000}),
        ],
    },
    "en": {
        "titles": ["Park", "River", "Forest", "Garden", "Lake", "Sun"],
        "columns": [
            dict(id="name", label="Building", example="Park", type="text", searchable=True, sortable=True),
            dict(id="district", label="District", example="in Central", type="enum", sortable=True,
                 values={"Central": ["downtown", "center"], "North": [], "South": []}),
            dict(id="area", label="Area", type="number", sortable=True,
                 min=20, max=120, units={"m²": 1, "meters": 1}),
            dict(id="price", label="Rent", aliases=["price"], type="number", sortable=True,
                 min=500, max=3500, units={"dollars": 1}),
        ],
    },
}


def catalog():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE apartments (id INTEGER, lang TEXT, name TEXT, normalized TEXT, district TEXT, area INTEGER, price INTEGER)")
    for lang, config in LANGUAGES.items():
        districts = list(config["columns"][1]["values"])
        for i in range(120):
            name = config["titles"][i % 6] + " " + str(i // 6 + 1)
            price = 2000000 + (i * 170000 % 12000000) if lang == "ru" else 500 + i * 73 % 3000
            db.execute("INSERT INTO apartments VALUES (?,?,?,?,?,?,?)",
                       (i + 1, lang, name, name.casefold(), districts[(i // 2 + i // 6) % 3],
                        20 + i * 17 % 101, price))
    db.execute("PRAGMA query_only=ON")
    return db


def query(db, lang, data):
    if not isinstance(data, dict) or set(data) - {"page", "pageSize", "search", "filters", "sort"}:
        raise ValueError()
    columns = {c["id"]: c for c in LANGUAGES[lang]["columns"]}
    page, size = data.get("page", 1), data.get("pageSize", 10)
    if type(page) != int or type(size) != int or not 1 <= page <= 10000 or not 1 <= size <= 50:
        raise ValueError()
    text, filters = data.get("search", ""), data.get("filters", {})
    if not isinstance(text, str) or len(text) > 100 or not isinstance(filters, dict):
        raise ValueError()
    for key, value in filters.items():
        column = columns[key]
        if column["type"] == "enum" and isinstance(value, str) and value in column["values"]:
            continue
        if (column["type"] == "number" and isinstance(value, list) and len(value) == 2
                and all(type(x) in (float, int) and math.isfinite(x) for x in value)
                and column["min"] <= value[0] <= value[1] <= column["max"]):
            continue
        raise ValueError()
    order = ""
    if "sort" in data:
        sort = data["sort"]
        if not isinstance(sort, dict) or set(sort) != {"id", "direction"}:
            raise ValueError()
        key, direction = sort["id"], sort["direction"]
        if not columns[key]["sortable"] or direction not in ("asc", "desc"):
            raise ValueError()
        order = key + ":" + direction
    params = {
        "lang": lang, "search": text.strip().casefold(),
        "district": filters.get("district"),
        "area_min": filters.get("area", [None, None])[0],
        "area_max": filters.get("area", [None, None])[1],
        "price_min": filters.get("price", [None, None])[0],
        "price_max": filters.get("price", [None, None])[1],
        "sort": order, "size": size, "offset": (page - 1) * size,
    }
    clause = """
        FROM apartments
        WHERE lang = :lang AND instr(normalized, :search) > 0
          AND (:district IS NULL OR district = :district)
          AND (:area_min IS NULL OR area BETWEEN :area_min AND :area_max)
          AND (:price_min IS NULL OR price BETWEEN :price_min AND :price_max)
    """
    total = db.execute("SELECT COUNT(*)" + clause, params).fetchone()[0]
    rows = db.execute("SELECT id,name,district,area,price" + clause + """
        ORDER BY
          CASE WHEN :sort = 'name:asc' THEN name END ASC,
          CASE WHEN :sort = 'name:desc' THEN name END DESC,
          CASE WHEN :sort = 'district:asc' THEN district END ASC,
          CASE WHEN :sort = 'district:desc' THEN district END DESC,
          CASE WHEN :sort = 'area:asc' THEN area END ASC,
          CASE WHEN :sort = 'area:desc' THEN area END DESC,
          CASE WHEN :sort = 'price:asc' THEN price END ASC,
          CASE WHEN :sort = 'price:desc' THEN price END DESC,
          id
        LIMIT :size OFFSET :offset
    """, params)
    return {"total": total, "rows": [dict(row) for row in rows]}


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve(self, method):
        url = urlsplit(self.path)
        lang = parse_qs(url.query).get("lang", [""])[0]
        if lang not in LANGUAGES:
            return self.send_json(400, {"error": "Invalid language"})
        if method == "GET" and url.path == PREFIX + "metadata":
            return self.send_json(200, {"language": lang, "columns": LANGUAGES[lang]["columns"]})
        if method != "POST" or url.path != PREFIX + "search":
            return self.send_json(404, {"error": "Unknown endpoint"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            data = json.loads(self.rfile.read(size).decode("utf-8"))
            result = query(self.server.db, lang, data)
        except (ValueError, KeyError, TypeError, OverflowError, RecursionError):
            return self.send_json(400, {"error": "Invalid query"})
        self.send_json(200, result)

    def do_GET(self):
        self.serve("GET")

    def do_POST(self):
        self.serve("POST")


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", 8291), Handler)
    server.db = catalog()
    server.serve_forever()
