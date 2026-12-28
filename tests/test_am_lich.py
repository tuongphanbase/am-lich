"""Tests for am_lich.py (the Python lunar calendar the email bot uses)."""
import json
import os
import re
import sys
import unittest
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import am_lich as A  # noqa: E402

# Tết Nguyên đán ở Việt Nam (giờ UTC+7). 1985, 2007, 2030 khác với Trung Quốc (UTC+8).
TET = {1985: (21, 1), 2007: (17, 2), 2020: (25, 1), 2021: (12, 2), 2022: (1, 2), 2023: (22, 1),
       2024: (10, 2), 2025: (29, 1), 2026: (17, 2), 2027: (6, 2), 2028: (26, 1), 2029: (13, 2), 2030: (2, 2)}
LEAP = {1984: 0, 1985: 2, 2020: 4, 2023: 2, 2025: 6, 2026: 0, 2028: 5, 2033: 11}


class KnownDates(unittest.TestCase):
    def test_tet(self):
        for year, (d, m) in TET.items():
            self.assertEqual(A.lunar_to_solar(1, 1, year), (d, m, year), year)
            info = A.solar_to_lunar(d, m, year)
            self.assertEqual((info["day"], info["month"], info["year"], info["leap"]), (1, 1, year, False))

    def test_leap_months(self):
        for year, month in LEAP.items():
            self.assertEqual(A.leap_month_of(year), month, year)

    def test_no_such_leap_month(self):
        self.assertIsNone(A.lunar_to_solar(1, 3, 2026, True))
        self.assertEqual(A.lunar_to_solar(1, 6, 2025, True), (25, 7, 2025))

    def test_can_chi(self):
        self.assertEqual(A.can_chi_year(2026), "Bính Ngọ")
        self.assertEqual(A.can_chi_year(2027), "Đinh Mùi")
        self.assertEqual(A.can_chi_day(A.jd_from_date(1, 1, 2000)), "Mậu Ngọ")

    def test_holidays_2026(self):
        self.assertEqual(A.lunar_to_solar(10, 3, 2026), (26, 4, 2026))  # Giỗ tổ
        self.assertEqual(A.lunar_to_solar(15, 8, 2026), (25, 9, 2026))  # Trung thu


class RoundTrip(unittest.TestCase):
    def test_every_day_1900_2100(self):
        d = date(1900, 1, 1)
        while d <= date(2100, 12, 31):
            l = A.solar_to_lunar(d.day, d.month, d.year)
            self.assertEqual(A.lunar_to_solar(l["day"], l["month"], l["year"], l["leap"]),
                             (d.day, d.month, d.year), d)
            d += timedelta(days=1)


class MatchesJavaScript(unittest.TestCase):
    """tests/fixtures/sample.json is made from amlich.js (tools/make-fixture.js)."""

    def test_sample(self):
        with open(os.path.join(ROOT, "tests", "fixtures", "sample.json"), encoding="utf-8") as f:
            rows = json.load(f)["rows"]
        self.assertGreater(len(rows), 4000)
        for iso, d, m, y, leap, days, tk in rows:
            yy, mm, dd = map(int, iso.split("-"))
            l = A.solar_to_lunar(dd, mm, yy)
            got = (l["day"], l["month"], l["year"], int(l["leap"]), l["month_days"], A.tiet_khi_index(l["jd"]))
            self.assertEqual(got, (d, m, y, leap, days, tk), iso)

    def test_same_holiday_tables(self):
        with open(os.path.join(ROOT, "amlich.js"), encoding="utf-8") as f:
            js = f.read()
        solar = re.findall(r"\[(\d+), (\d+), '([^']+)', (true|false)\]", js)
        self.assertEqual([(int(a), int(b), c, e == "true") for a, b, c, e in solar], A.SOLAR_HOLIDAYS)
        lunar = re.findall(r"\[(\d+), (\d+), '([^']+)', (true|false), (true|false)\]", js)
        self.assertEqual([(int(a), int(b), c, e == "true", f == "true") for a, b, c, e, f in lunar], A.LUNAR_HOLIDAYS)


class Events(unittest.TestCase):
    def names(self, d, personal=None):
        return [e["name"] for e in A.events_on(d, personal)]

    def test_tet_and_giao_thua(self):
        self.assertIn("Giao thừa (Tất niên)", self.names(date(2027, 2, 5)))
        ev = A.events_on(date(2027, 2, 6))
        self.assertEqual(ev[0]["name"], "Tết Nguyên đán (mùng 1)")
        self.assertTrue(ev[-1]["quiet"])  # "Mùng một tháng Giêng" is hidden behind Tết

    def test_ram_and_mung_mot(self):
        self.assertEqual(self.names(date(2027, 1, 22)), ["Rằm tháng Chạp"])
        self.assertEqual(self.names(date(2027, 1, 8)), ["Mùng một tháng Chạp"])

    def test_leap_month_has_no_festival(self):
        # 15/6 nhuận 2025 is a rằm but no festival.
        d = A.lunar_to_solar(15, 6, 2025, True)
        self.assertEqual(self.names(date(d[2], d[1], d[0])), ["Rằm tháng Sáu nhuận"])

    def test_thanh_minh(self):
        self.assertIn("Tết Thanh minh", self.names(date(2026, 4, 5)))

    def test_personal_day_30_in_short_month(self):
        personal = [{"name": "Giỗ bà", "day": 30, "month": 12}]
        # Tháng Chạp Bính Ngọ (2026) only has 29 days, so it falls on 29/12.
        first = A.lunar_to_solar(1, 12, 2026)
        info = A.solar_to_lunar(*first)
        self.assertEqual(info["month_days"], 29)
        d = A.lunar_to_solar(29, 12, 2026)
        self.assertIn("Giỗ bà", self.names(date(d[2], d[1], d[0]), personal))


if __name__ == "__main__":
    unittest.main()
