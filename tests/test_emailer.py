"""Tests for am_lich_emailer.py. No network, nothing is sent."""
import json
import os
import shutil
import sys
import tempfile
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import am_lich_emailer as E  # noqa: E402


class InTempDir(unittest.TestCase):
    def setUp(self):
        self.old = os.getcwd()
        self.dir = tempfile.mkdtemp()
        os.chdir(self.dir)

    def tearDown(self):
        os.chdir(self.old)
        shutil.rmtree(self.dir)


class Settings(unittest.TestCase):
    def test_defaults(self):
        cfg = E.settings({})
        self.assertEqual(cfg["days_before"], {1})
        self.assertEqual(cfg["major_days_before"], {7, 1})
        self.assertTrue(cfg["include_moon"])
        self.assertFalse(cfg["minor_holidays"])

    def test_overrides(self):
        cfg = E.settings({"DAYS_BEFORE": "0, 2", "MAJOR_DAYS_BEFORE": "14,x,999", "INCLUDE_MOON": "false",
                          "MINOR_HOLIDAYS": "true"})
        self.assertEqual(cfg["days_before"], {0, 2})
        self.assertEqual(cfg["major_days_before"], {14})
        self.assertFalse(cfg["include_moon"])
        self.assertTrue(cfg["minor_holidays"])


class Reminders(unittest.TestCase):
    cfg = E.settings({})

    def subjects(self, start, days):
        out = {}
        for i in range(days):
            d = start + timedelta(days=i)
            items = E.reminders(d, self.cfg)
            if items:
                out[d] = E.build_subject(items)
        return out

    def test_day_before_ram(self):
        self.assertEqual(self.subjects(date(2027, 1, 21), 1), {date(2027, 1, 21): "Ngày mai: Rằm tháng Chạp"})

    def test_week_before_tet(self):
        s = E.build_subject(E.reminders(date(2027, 1, 30), self.cfg))
        self.assertEqual(s, "Còn 7 ngày: Tết Nguyên đán (mùng 1)")

    def test_no_separate_email_for_mung_2_and_3(self):
        self.assertEqual(E.reminders(date(2027, 2, 6), self.cfg), [])
        self.assertEqual(E.reminders(date(2027, 2, 7), self.cfg), [])

    def test_minor_holidays_off_by_default(self):
        self.assertEqual(E.reminders(date(2027, 2, 2), self.cfg), [])  # 3/2
        cfg = E.settings({"MINOR_HOLIDAYS": "true"})
        self.assertEqual(E.reminders(date(2027, 2, 2), cfg)[0][2][0]["name"], "Ngày thành lập Đảng Cộng sản Việt Nam")

    def test_no_moon(self):
        cfg = E.settings({"INCLUDE_MOON": "false"})
        self.assertEqual(E.reminders(date(2027, 1, 21), cfg), [])

    def test_personal_week_before(self):
        personal = [{"name": "Giỗ ông nội", "day": 20, "month": 1}]  # 20 tháng Giêng 2027 = 25/2/2027
        items = E.reminders(date(2027, 2, 18), self.cfg, personal)
        self.assertEqual(E.build_subject(items), "Còn 7 ngày: Giỗ ông nội")

    def test_a_year_of_emails(self):
        n = len(self.subjects(date(2027, 1, 1), 365))
        self.assertTrue(30 <= n <= 60, n)


class Generate(InTempDir):
    def test_nothing_to_send(self):
        self.assertIsNone(E.generate(date(2027, 1, 10), E.settings({}), []))
        with open(os.path.join("email", "meta.json")) as f:
            self.assertEqual(json.load(f), {"send": False})

    def test_writes_draft(self):
        subject = E.generate(date(2027, 1, 21), E.settings({}), [])
        self.assertEqual(subject, "Ngày mai: Rằm tháng Chạp")
        with open(os.path.join("email", "body.txt"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("Rằm tháng Chạp năm Bính Ngọ", text)
        self.assertIn(E.SITE_URL, text)
        with open(os.path.join("email", "body.html"), encoding="utf-8") as f:
            self.assertIn("<b>", f.read())

    def test_html_escapes_personal_names(self):
        personal = [{"name": "<b>x</b>", "day": 16, "month": 12}]
        E.generate(date(2027, 1, 22), E.settings({}), personal)
        with open(os.path.join("email", "body.html"), encoding="utf-8") as f:
            self.assertIn("&lt;b&gt;x&lt;/b&gt;", f.read())

    def test_load_personal_skips_bad_rows(self):
        with open("ngay-rieng.json", "w", encoding="utf-8") as f:
            json.dump([{"name": "A", "day": 3, "month": 4}, {"name": "B", "day": 40, "month": 1}, {"day": 1}], f)
        with mock.patch("sys.stderr"):
            self.assertEqual(E.load_personal(), [{"name": "A", "day": 3, "month": 4}])

    def test_cmd_generate_marks_day_done_when_nothing(self):
        fixed = datetime(2027, 1, 10, 6, 30, tzinfo=timezone(timedelta(hours=7)))
        with mock.patch.object(E, "today_vn", return_value=fixed.date()), mock.patch("sys.stdout"):
            E.cmd_generate()
        with open(os.path.join("state", "daily_done.json")) as f:
            self.assertIn("date", json.load(f))

    def test_digest_has_today_and_the_reminders(self):
        with mock.patch.object(E, "today_vn", return_value=date(2027, 1, 21)), mock.patch("sys.stdout"):
            E.cmd_digest()
        with open(os.path.join("docs", "digest.json"), encoding="utf-8") as f:
            saved = json.load(f)
        lines = saved["blocks"][0]["lines"]
        self.assertTrue(lines[0].startswith("Hôm nay "))
        self.assertTrue(any(l.startswith("- Ngày mai") and "Rằm tháng Chạp" in l for l in lines), lines)
        self.assertEqual(saved["link"][1], E.SITE_URL)
        self.assertTrue(os.path.exists(os.path.join("state", "daily_done.json")))

    def test_send_without_draft_exits(self):
        env = {"GMAIL_ADDRESS": "a@example.com", "GMAIL_APP_PASSWORD": "x", "AM_LICH_RECIPIENT": "b@example.com"}
        with mock.patch.dict(os.environ, env), mock.patch("sys.stderr"):
            with self.assertRaises(SystemExit):
                E.cmd_send()

    def test_send_uses_botkit(self):
        E.generate(date(2027, 1, 21), E.settings({}), [])
        env = {"GMAIL_ADDRESS": "a@example.com", "GMAIL_APP_PASSWORD": "x", "AM_LICH_RECIPIENT": "b@example.com"}
        with mock.patch.dict(os.environ, env), mock.patch.object(E.botkit, "send_email") as send, \
                mock.patch("sys.stdout"):
            E.cmd_send()
        msg = send.call_args[0][0]
        self.assertEqual(msg["To"], "b@example.com")
        with open("latest.json", encoding="utf-8") as f:
            self.assertEqual(json.load(f)["subject"], "Ngày mai: Rằm tháng Chạp")

    def test_test_send_drafts_next_reminder_and_keeps_the_day_open(self):
        fixed = date(2026, 12, 28)   # nothing due; next is 31/12 (Tết Dương lịch tomorrow)
        with mock.patch.object(E, "today_vn", return_value=fixed), mock.patch.dict(os.environ, {"TEST_SEND": "true"}), \
                mock.patch("sys.stdout"):
            E.cmd_generate()
        with open(os.path.join("email", "subject.txt"), encoding="utf-8") as f:
            self.assertEqual(f.read(), "[Thử, nhắc của ngày 31/12] Ngày mai: Tết Dương lịch")
        self.assertFalse(os.path.exists(os.path.join("state", "daily_done.json")))
        env = {"GMAIL_ADDRESS": "a@example.com", "GMAIL_APP_PASSWORD": "x", "AM_LICH_RECIPIENT": "b@example.com"}
        with mock.patch.dict(os.environ, env), mock.patch.object(E.botkit, "send_email") as send, \
                mock.patch("sys.stdout"):
            E.cmd_send()
        self.assertTrue(send.called)
        self.assertFalse(os.path.exists("latest.json"), "test email does not replace latest.json")
        self.assertFalse(os.path.exists(os.path.join("state", "daily_done.json")))

    def test_no_test_send_without_the_flag(self):
        with mock.patch.object(E, "today_vn", return_value=date(2026, 12, 28)), mock.patch.dict(os.environ, {"TEST_SEND": ""}), \
                mock.patch("sys.stdout"):
            E.cmd_generate()
        with open(os.path.join("email", "meta.json")) as f:
            self.assertEqual(json.load(f), {"send": False})


if __name__ == "__main__":
    unittest.main()
