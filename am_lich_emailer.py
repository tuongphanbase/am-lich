"""Bot lịch âm: mỗi sáng xem các ngày sắp tới, nếu sắp đến rằm, mùng một,
ngày lễ hay ngày giỗ thì nhắc.

Từ 30/12/2026 bot không gửi email riêng: lời nhắc vào docs/digest.json và
email "Tổng hợp buổi sáng" của emailer-dashboard có mục "Lịch âm".

    python am_lich_emailer.py digest     # lưu mục hôm nay vào docs/digest.json (workflow chạy lệnh này)
    python am_lich_emailer.py generate   # soạn email riêng vào thư mục email/
    python am_lich_emailer.py send       # gửi qua Gmail (cần GMAIL_ADDRESS, GMAIL_APP_PASSWORD, AM_LICH_RECIPIENT)
    python am_lich_emailer.py preview    # preview.html / preview.txt, không gửi gì

Không gọi mạng khi soạn: lịch được tính tại chỗ bằng am_lich.py.

Tuỳ chọn (Repository variables trong GitHub, đều có giá trị mặc định):
- DAYS_BEFORE: báo trước bao nhiêu ngày cho mọi sự kiện, mặc định "1".
- MAJOR_DAYS_BEFORE: báo thêm cho ngày lớn (Tết, Giỗ tổ, Trung thu, ngày giỗ...), mặc định "7,1".
- INCLUDE_MOON: "false" để bỏ rằm và mùng một.
- MINOR_HOLIDAYS: "true" để báo cả ngày lễ nhỏ (Valentine, Noel, 20/11...). Mặc định chỉ báo
  ngày nghỉ lễ và ngày lớn.
Ngày giỗ, ngày riêng: ngay-rieng.json, dạng [{"name": "Giỗ ông nội", "day": 12, "month": 3}] (âm lịch).
"""
import html
import json
import os
import shutil
import sys
from datetime import date, datetime, timedelta, timezone
from email.utils import formataddr

import am_lich
import botkit

SCRIPT_VERSION = 1
EMAIL_DIR = "email"
LAST_EMAIL_FILE = "latest.json"
PERSONAL_FILE = "ngay-rieng.json"
SITE_URL = "https://tuongphanbase.github.io/am-lich/"
SENDER_NAME = "Lịch âm"
LOOKAHEAD = 30
VN = timezone(timedelta(hours=7))
# Mùng 2, mùng 3 Tết đi liền mùng 1, nên không gửi email nhắc riêng.
NO_REMIND = {"Tết Nguyên đán (mùng 2)", "Tết Nguyên đán (mùng 3)"}


def _days(value, default):
    out = set()
    for part in (value if value not in (None, "") else default).split(","):
        part = part.strip()
        if part.isdigit() and int(part) <= 60:
            out.add(int(part))
    return out


def _flag(value, default=True):
    if value in (None, ""):
        return default
    return value.strip().lower() not in ("0", "false", "no", "khong", "không")


def settings(env=None):
    env = os.environ if env is None else env
    return {
        "days_before": _days(env.get("DAYS_BEFORE"), "1"),
        "major_days_before": _days(env.get("MAJOR_DAYS_BEFORE"), "7,1"),
        "include_moon": _flag(env.get("INCLUDE_MOON")),
        "minor_holidays": _flag(env.get("MINOR_HOLIDAYS"), default=False),
    }


def load_personal(path=PERSONAL_FILE):
    data = botkit.load_json(path, default=[]) or []
    out = []
    if not isinstance(data, list):
        print(f"{path} is not a list - ignored.", file=sys.stderr)
        return out
    for p in data:
        try:
            name, day, month = str(p["name"]).strip(), int(p["day"]), int(p["month"])
        except (KeyError, TypeError, ValueError):
            print(f"Skipping a bad entry in {path}: {p!r}", file=sys.stderr)
            continue
        if name and 1 <= day <= 30 and 1 <= month <= 12:
            out.append({"name": name[:80], "day": day, "month": month})
    return out


def _wanted(ev, offset, cfg):
    if ev.get("quiet") or ev["name"] in NO_REMIND:
        return False
    if ev["kind"] == "moon":
        return cfg["include_moon"] and offset in cfg["days_before"]
    if not ev["major"] and not ev["off"] and not cfg["minor_holidays"]:
        return False
    if offset in cfg["days_before"]:
        return True
    return ev["major"] and offset in cfg["major_days_before"]


def reminders(today, cfg, personal=None):
    """[(offset, date, [events])] that today's email should mention, nearest first."""
    out = []
    for offset in sorted(cfg["days_before"] | cfg["major_days_before"]):
        d = today + timedelta(days=offset)
        evs = [e for e in am_lich.events_on(d, personal) if _wanted(e, offset, cfg)]
        if evs:
            out.append((offset, d, evs))
    return out


def _shown(ev, cfg):
    """Whether the "next 30 days" list shows this event."""
    if ev.get("quiet"):
        return False
    if ev["kind"] == "moon":
        return cfg["include_moon"]
    return cfg["minor_holidays"] or ev["major"] or ev["off"]


def _when(offset):
    return {0: "Hôm nay", 1: "Ngày mai", 2: "Ngày kia"}.get(offset, f"Còn {offset} ngày")


def _solar_text(d):
    jd = am_lich.jd_from_date(d.day, d.month, d.year)
    return f"{am_lich.THU[am_lich.weekday(jd)]}, {d.day}/{d.month}/{d.year}"


def build_subject(items):
    first_offset, _, evs = items[0]
    head = f"{_when(first_offset)}: " + ", ".join(e["name"] for e in evs)
    more = sum(len(e) for _, _, e in items[1:])
    return head + (f" (và {more} dịp khác)" if more else "")


def build_plain_text(items, today, upcoming):
    lines = [f"Hôm nay {_solar_text(today)}, tức {am_lich.lunar_text(today)}.", ""]
    for offset, d, evs in items:
        lines.append(f"{_when(offset)} ({_solar_text(d)}, {am_lich.lunar_text(d)}):")
        for e in evs:
            lines.append(f"  - {e['name']}" + (" (nghỉ lễ)" if e["off"] else ""))
        lines.append("")
    if upcoming:
        lines.append(f"{LOOKAHEAD} ngày tới:")
        for d, evs in upcoming:
            names = ", ".join(e["name"] for e in evs)
            lines.append(f"  {d.day}/{d.month}: {names}")
        lines.append("")
    lines.append(f"Xem lịch: {SITE_URL}")
    return "\n".join(lines) + "\n"


def build_html(items, today, upcoming):
    esc = html.escape
    parts = [
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;color:#222">',
        f'<p style="color:#666;margin:0 0 12px">Hôm nay {esc(_solar_text(today))}, '
        f'tức <b>{esc(am_lich.lunar_text(today))}</b>.</p>',
    ]
    for offset, d, evs in items:
        parts.append('<div style="border-left:4px solid #c0392b;padding:6px 12px;margin:10px 0;background:#fbf8f2">')
        parts.append(f'<div style="font-size:13px;color:#666">{esc(_when(offset))} · {esc(_solar_text(d))}</div>')
        parts.append(f'<div style="font-size:13px;color:#b7791f">{esc(am_lich.lunar_text(d))}</div>')
        for e in evs:
            tag = ' <span style="font-size:12px;color:#c0392b">(nghỉ lễ)</span>' if e["off"] else ""
            parts.append(f'<div style="font-size:18px;font-weight:bold;margin-top:4px">{esc(e["name"])}{tag}</div>')
        parts.append("</div>")
    if upcoming:
        parts.append(f'<h3 style="font-size:15px;margin:18px 0 6px">{LOOKAHEAD} ngày tới</h3>')
        parts.append('<table style="border-collapse:collapse;font-size:14px">')
        for d, evs in upcoming:
            names = ", ".join(esc(e["name"]) for e in evs)
            parts.append(f'<tr><td style="padding:2px 10px 2px 0;color:#666;white-space:nowrap">{d.day}/{d.month}</td>'
                         f"<td>{names}</td></tr>")
        parts.append("</table>")
    parts.append(f'<p style="margin-top:18px"><a href="{SITE_URL}">Xem lịch âm dương</a></p></div>')
    return "\n".join(parts)


def upcoming_list(today, cfg, personal=None):
    out = []
    for d, evs in am_lich.upcoming(today + timedelta(days=1), LOOKAHEAD, personal):
        evs = [e for e in evs if _shown(e, cfg)]
        if evs:
            out.append((d, evs))
    return out[:15]


def today_vn(now=None):
    return (now or datetime.now(VN)).astimezone(VN).date()


def _clear_email_dir():
    shutil.rmtree(EMAIL_DIR, ignore_errors=True)
    os.makedirs(EMAIL_DIR)


def _write(name, text):
    with open(os.path.join(EMAIL_DIR, name), "w", encoding="utf-8") as f:
        f.write(text)


def generate(today, cfg, personal):
    """Write the draft for `today` into EMAIL_DIR. Returns the subject, or None if nothing to send."""
    _clear_email_dir()
    items = reminders(today, cfg, personal)
    if not items:
        _write("meta.json", json.dumps({"send": False}))
        return None
    upcoming = upcoming_list(today, cfg, personal)
    subject = build_subject(items)
    _write("subject.txt", subject)
    _write("body.txt", build_plain_text(items, today, upcoming))
    _write("body.html", build_html(items, today, upcoming))
    _write("meta.json", json.dumps({"send": True}))
    return subject


def generate_test(today, cfg, personal, horizon=60):
    """Manual test run: draft the next reminder within `horizon` days, marked as a test."""
    for i in range(1, horizon + 1):
        day = today + timedelta(days=i)
        subject = generate(day, cfg, personal)
        if subject:
            subject = f"[Thử, nhắc của ngày {day.day}/{day.month}] {subject}"
            _write("subject.txt", subject)
            _write("meta.json", json.dumps({"send": True, "test": True}))
            return subject
    return None


DIGEST_UPCOMING = 6  # dates in the "next 30 days" lines of the morning summary


def digest_section(today, cfg, personal):
    """Today's part of the morning summary email: today's lunar date, then
    the reminders (as in the email) and the next few dates."""
    lines = [f"Hôm nay {_solar_text(today)}, tức {am_lich.lunar_text(today)}."]
    for offset, d, evs in reminders(today, cfg, personal):
        names = ", ".join(e["name"] + (" (nghỉ lễ)" if e["off"] else "") for e in evs)
        lines.append(f"- {_when(offset)} ({d.day}/{d.month}, {am_lich.lunar_text(d)}): {names}")
    upcoming = upcoming_list(today, cfg, personal)[:DIGEST_UPCOMING]
    blocks = [{"type": "lines", "lines": lines}]
    if upcoming:
        blocks.append({"type": "lines", "heading": f"{LOOKAHEAD} ngày tới",
                       "lines": [f"{d.day}/{d.month}: " + ", ".join(e["name"] for e in evs) for d, evs in upcoming]})
    text = [line.removeprefix("- ") for b in blocks for line in b["lines"]]
    return {"blocks": blocks, "text": text, "link": ("Xem lịch âm dương", SITE_URL)}


def cmd_digest():
    today = today_vn()
    part = digest_section(today, settings(), load_personal())
    botkit.save_digest(blocks=part["blocks"], text=part["text"], link=part["link"])
    botkit.mark_daily_done()
    print(f"Saved {botkit.DIGEST_FILE} for {today}: {part['text'][0]}")
    return part


def cmd_generate():
    today = today_vn()
    cfg = settings()
    print(f"am_lich_emailer.py version {SCRIPT_VERSION}, today {today} ({am_lich.lunar_text(today)})")
    personal = load_personal()
    subject = generate(today, cfg, personal)
    if subject is None and os.environ.get("TEST_SEND", "").lower() in ("1", "true", "yes"):
        subject = generate_test(today, cfg, personal)
        if subject:
            print(f"Test email (nothing due today): {subject}")
            return
    if subject is None:
        print("Nothing coming up that needs a reminder - no email today.")
        botkit.mark_daily_done()
        return
    print(f"Generated email: {subject}")


def cmd_send():
    sender, password, recipient = botkit.require_env("GMAIL_ADDRESS", "GMAIL_APP_PASSWORD", "AM_LICH_RECIPIENT")
    draft = botkit.read_draft(EMAIL_DIR)
    if draft["meta"] is None:
        print("No meta.json found - run 'generate' first.", file=sys.stderr)
        sys.exit(1)
    if not draft["meta"].get("send"):
        print("Nothing to send this run.")
        return
    msg = botkit.build_email(draft["subject"], formataddr((SENDER_NAME, sender)), recipient,
                             draft["text"], draft["html"], charset="utf-8")
    botkit.send_email(msg, sender, password)
    print("Sent!")
    if draft["meta"].get("test"):
        return   # a test email neither ends the day nor replaces latest.json
    botkit.mark_daily_done()
    botkit.save_json(LAST_EMAIL_FILE, {"subject": draft["subject"], "preview": draft["text"][:1500],
                                       "sent_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})


def cmd_preview():
    """preview.html / preview.txt for 13/2/2027 (a week before Rằm tháng Giêng), no network."""
    today = date(2027, 2, 13)
    cfg = settings({})
    personal = [{"name": "Giỗ ông nội (ví dụ)", "day": 20, "month": 1}]
    items = reminders(today, cfg, personal)
    upcoming = upcoming_list(today, cfg, personal)
    with open("preview.html", "w", encoding="utf-8") as f:
        f.write(build_html(items, today, upcoming))
    with open("preview.txt", "w", encoding="utf-8") as f:
        f.write(build_subject(items) + "\n\n" + build_plain_text(items, today, upcoming))
    print("Wrote preview.html and preview.txt")


def main():
    commands = {"digest": cmd_digest, "generate": cmd_generate, "send": cmd_send, "preview": cmd_preview}
    if len(sys.argv) != 2 or sys.argv[1] not in commands:
        print("Usage: python am_lich_emailer.py [digest|generate|send|preview]", file=sys.stderr)
        sys.exit(2)
    commands[sys.argv[1]]()


if __name__ == "__main__":
    main()
