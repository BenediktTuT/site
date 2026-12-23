import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / "index.html").read_text()
        cls.js = (ROOT / "js" / "app.js").read_text()
        cls.data = json.loads((ROOT / "data" / "manhattan.json").read_text())

    def test_records_add_up(self):
        r = self.data["records"]
        self.assertEqual(r["usable"] + sum(e["rows"] for e in r["excluded"]), r["records"])

    def test_headline_claims_hold(self):
        for c in self.data["scores"]["by_class"]:
            self.assertLess(c["model"], c["comps"], c["asset_class"])
        self.assertEqual(max(self.data["drivers"], key=lambda d: d["move"])["label"], "location")
        self.assertLess(self.data["backtest"]["rank_corr"], 0.2)   # "too weak to act on"

    def test_every_number_slot_is_filled(self):
        block = re.search(r"const values = \{(.*?)\n  \};", self.js, re.S).group(1)
        for slot in set(re.findall(r'data-n="(\w+)"', self.html)):
            self.assertRegex(block, rf"\b{slot}:")

    def test_nothing_loaded_from_elsewhere(self):
        for name in ("index.html", "style.css", "js/app.js", "js/city.js", "js/color.js", "js/flow.js"):
            urls = re.findall(r"https?://[^\s\"')]+", (ROOT / name).read_text())
            self.assertEqual([u for u in urls if u != "http://www.w3.org/2000/svg"], [], name)

    def test_city_file_matches(self):
        raw = (ROOT / "data" / "city.bin").read_bytes()
        self.assertEqual(len(raw), 8 * self.data["city"]["lots"])
        hoods = {raw[i] + 256 * raw[i + 1] for i in range(6, len(raw), 8)}
        self.assertEqual(hoods, set(range(len(self.data["city"]["neighborhoods"]))))
        names = {n["name"] for n in self.data["city"]["neighborhoods"]}
        self.assertTrue({g["neighborhood"] for g in self.data["groups"]} <= names)

    def test_only_aggregates(self):
        text = json.dumps(self.data).lower()
        for word in ("bbl", "address", "sale_price"):
            self.assertNotIn(word, text)
        self.assertTrue(all(g["n"] >= 5 for g in self.data["groups"]))


if __name__ == "__main__":
    unittest.main()
