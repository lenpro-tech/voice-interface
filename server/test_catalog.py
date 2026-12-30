import unittest
from catalog import catalog, query


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.db = catalog()

    def tearDown(self):
        self.db.close()

    def test_search_across_pages(self):
        for lang, term in [("ru", "ПАРК"), ("en", "Park")]:
            result = query(self.db, lang, {"search": term, "page": 2, "pageSize": 6})
            self.assertEqual(result["total"], 20)
            self.assertEqual(len(result["rows"]), 6)
            self.assertEqual(result["rows"][0]["id"], 37)

    def test_filter_and_sort_before_page(self):
        data = {"filters": {"district": "Центр", "area": [40, 100]},
                "sort": {"id": "price", "direction": "desc"}, "pageSize": 5}
        result = query(self.db, "ru", data)
        self.assertGreater(result["total"], 5)
        self.assertTrue(all(r["district"] == "Центр" and 40 <= r["area"] <= 100 for r in result["rows"]))
        prices = [r["price"] for r in result["rows"]]
        self.assertEqual(prices, sorted(prices, reverse=True))
        self.assertGreater(prices[0], 10000000)

    def test_reject_invalid_values(self):
        for request in [{"sort": {"id": "price; DROP TABLE apartments", "direction": "asc"}},
                        {"pageSize": 1000}, {"filters": {"area": [90, 30]}},
                        {"filters": {"district": "unknown"}}, {"page": True}]:
            with self.assertRaises((ValueError, KeyError)):
                query(self.db, "ru", request)


if __name__ == "__main__":
    unittest.main()
