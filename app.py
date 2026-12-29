import calendar
import os
import secrets
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "reservations.db"
SECRET_PATH = ROOT / ".flask_secret"
DIST = ROOT / "frontend" / "dist"

app = Flask(__name__, static_folder=None)


def load_secret():
    if SECRET_PATH.exists():
        return SECRET_PATH.read_text().strip()
    secret = secrets.token_hex(32)
    SECRET_PATH.write_text(secret)
    return secret


app.secret_key = load_secret()


def get_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    connection = get_db()
    connection.executescript((ROOT / "schema.sql").read_text())
    columns = {row[1] for row in connection.execute("PRAGMA table_info(members)")}
    if "password_hash" not in columns:
        connection.execute("ALTER TABLE members ADD COLUMN password_hash TEXT")
    connection.executescript((ROOT / "seed.sql").read_text())
    connection.commit()
    connection.close()


def find_member(member_id):
    connection = get_db()
    member = connection.execute(
        "SELECT id, name, password_hash FROM members WHERE id = ?",
        (member_id,),
    ).fetchone()
    connection.close()
    return member


def sign_in(member):
    session.clear()
    session["logged_in"] = True
    session["member_id"] = member["id"]
    session["member_name"] = member["name"]


def current_member():
    if not session.get("logged_in") or not session.get("member_id"):
        return None
    member = find_member(session.get("member_id"))
    if member is None or not member["password_hash"]:
        return None
    return member


@app.before_request
def prepare():
    init_db()


DAY_START_HOUR = 6
DAY_END_HOUR = 24
WORKOUT_ITEMS = {"Peloton treadmill", "Peloton bike"}
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
ITEM_LOGOS = {
    "PlayStation": "playstation",
    "Peloton treadmill": "shoe",
    "Peloton bike": "bike",
    "Comfy corner": "couch",
}


def session_hours(item_name):
    return 1 if item_name in WORKOUT_ITEMS else 2


def clock_label(value):
    hour = int(value.split(":")[0])
    if hour == 24:
        hour = 0
    suffix = "AM" if hour < 12 else "PM"
    shown = hour % 12 or 12
    return f"{shown}:00 {suffix}"


def range_label(start_time, end_time):
    return f"{clock_label(start_time)} – {clock_label(end_time)}"


def sessions_for_item(item_name):
    step = session_hours(item_name)
    sessions = []
    hour = DAY_START_HOUR
    while hour < DAY_END_HOUR:
        start = f"{hour:02d}:00"
        end = f"{hour + step:02d}:00"
        sessions.append((start, end, range_label(start, end)))
        hour += step
    return sessions


def session_by_start(item_name):
    return {start: (start, end, label) for start, end, label in sessions_for_item(item_name)}


def times_overlap(start_a, end_a, start_b, end_b):
    return start_a < end_b and start_b < end_a


def booking_window():
    today = date.today()
    return today, today + timedelta(days=7)


def parse_day(value):
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def session_start(day, start_time):
    hour = int(start_time.split(":")[0])
    return datetime(day.year, day.month, day.day, hour)


def is_high_demand(item_name, day, start):
    return item_name == "PlayStation" and day.weekday() == 4 and start >= "18:00"


def booking_block_reason(item_name, day, start, own_bookings, now):
    first_day, last_day = booking_window()
    if day < first_day or day > last_day:
        return "This day is outside the booking window."
    if session_start(day, start) < now + timedelta(hours=2):
        return "Booking closes 2 hours before this session."

    own_starts = [own_start for own_start, _own_end in own_bookings]
    booked_high_demand = any(
        is_high_demand(item_name, day, own_start) for own_start in own_starts
    )
    if booked_high_demand:
        return "You already booked a high-demand hour, so this item is done for today."
    if is_high_demand(item_name, day, start) and own_starts:
        return "A high-demand hour is the only session you can book for this item today."

    if len(own_bookings) >= 2:
        return "You already have 2 sessions of this item today."
    end = session_by_start(item_name)[start][1]
    for own_start, own_end in own_bookings:
        if own_end == start or end == own_start:
            return "You cannot book two sessions in a row."
    return None


def month_cells(year, month, first_day, last_day):
    weeks = calendar.Calendar(firstweekday=0).monthdayscalendar(year, month)
    cells = []
    for week in weeks:
        for day_number in week:
            if day_number == 0:
                cells.append({"day": None})
                continue
            current = date(year, month, day_number)
            cells.append(
                {
                    "day": day_number,
                    "iso": current.isoformat(),
                    "open": first_day <= current <= last_day,
                }
            )
    return cells


def item_payload(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "logo": ITEM_LOGOS.get(row["name"], "couch"),
    }


def lookup_item(item_id):
    connection = get_db()
    item = connection.execute(
        "SELECT id, name FROM items WHERE id = ?",
        (item_id,),
    ).fetchone()
    connection.close()
    return item


def login_error():
    if current_member() is None:
        session.clear()
        return jsonify({"error": "Log in first."}), 401
    return None


def booking_error():
    return login_error()


def slot_rows(item_id, item_name, member_id, day):
    connection = get_db()
    rows = connection.execute(
        """
        SELECT reservations.id, reservations.start_time, reservations.end_time,
               reservations.member_id, members.name
        FROM reservations
        JOIN members ON members.id = reservations.member_id
        WHERE reservations.item_id = ? AND reservations.day = ?
        """,
        (item_id, day.isoformat()),
    ).fetchall()
    own = connection.execute(
        """
        SELECT start_time, end_time
        FROM reservations
        WHERE member_id = ? AND item_id = ? AND day = ?
        """,
        (member_id, item_id, day.isoformat()),
    ).fetchall()
    connection.close()

    own_bookings = [(row["start_time"], row["end_time"]) for row in own]
    now = datetime.now()
    slots = []
    for start, end, label in sessions_for_item(item_name):
        row = next(
            (
                booked
                for booked in rows
                if times_overlap(start, end, booked["start_time"], booked["end_time"])
            ),
            None,
        )
        if row:
            mine = row["member_id"] == member_id
            slots.append(
                {
                    "start": start,
                    "label": label,
                    "state": "taken",
                    "detail": "Booked by you" if mine else f"Booked by {row['name']}",
                    "can_cancel": mine,
                    "reservation_id": row["id"],
                    "high_demand": is_high_demand(item_name, day, start),
                }
            )
            continue

        reason = booking_block_reason(item_name, day, start, own_bookings, now)
        slots.append(
            {
                "start": start,
                "label": label,
                "state": "free" if reason is None else "closed",
                "detail": "Open" if reason is None else reason,
                "can_cancel": False,
                "reservation_id": None,
                "high_demand": is_high_demand(item_name, day, start),
            }
        )
    return slots


@app.get("/api/me")
def api_me():
    member = current_member()
    if session.get("logged_in") and member is None:
        session.clear()
    connection = get_db()
    members = connection.execute(
        "SELECT id, name, password_hash FROM members ORDER BY id"
    ).fetchall()
    items = connection.execute("SELECT id, name FROM items ORDER BY id").fetchall()
    connection.close()
    return jsonify(
        {
            "logged_in": member is not None,
            "member_id": None if member is None else member["id"],
            "member_name": None if member is None else member["name"],
            "members": [
                {
                    "id": row["id"],
                    "name": row["name"],
                    "needs_password": row["password_hash"] is None,
                }
                for row in members
            ],
            "items": [item_payload(row) for row in items],
        }
    )


@app.post("/api/setup")
def api_setup():
    payload = request.get_json(silent=True) or {}
    member = find_member(payload.get("member_id"))
    password = payload.get("password", "")
    confirm = payload.get("confirm", "")
    if member is None:
        return jsonify({"error": "That profile was not found."}), 404
    if member["password_hash"]:
        return jsonify({"error": "That account already has a password."}), 400
    if len(password) < 8:
        return jsonify({"error": "Use at least 8 characters."}), 400
    if password != confirm:
        return jsonify({"error": "Those passwords do not match."}), 400
    connection = get_db()
    cursor = connection.execute(
        "UPDATE members SET password_hash = ? WHERE id = ? AND password_hash IS NULL",
        (generate_password_hash(password), member["id"]),
    )
    connection.commit()
    connection.close()
    if cursor.rowcount != 1:
        return jsonify({"error": "That account already has a password."}), 400
    saved = find_member(member["id"])
    sign_in(saved)
    return jsonify({"ok": True, "member_id": saved["id"], "member_name": saved["name"]})


@app.post("/api/login")
def api_login():
    payload = request.get_json(silent=True) or {}
    member = find_member(payload.get("member_id"))
    password = payload.get("password", "")
    if member is None:
        return jsonify({"error": "That profile was not found."}), 404
    if not member["password_hash"]:
        return jsonify({"error": "Set a password for this account first."}), 400
    if check_password_hash(member["password_hash"], password):
        sign_in(member)
        return jsonify({"ok": True, "member_id": member["id"], "member_name": member["name"]})
    return jsonify({"error": "That password is not right."}), 401


@app.post("/api/logout")
def api_logout():
    session.clear()
    return jsonify({"ok": True})


@app.post("/api/profile")
def api_profile():
    return jsonify({"error": "Enter that person's password to switch accounts."}), 403


@app.get("/api/bookings")
def api_bookings():
    blocked = booking_error()
    if blocked:
        return blocked
    connection = get_db()
    rows = connection.execute(
        """
        SELECT reservations.id, reservations.item_id, reservations.day, reservations.start_time,
               reservations.end_time, items.name AS item_name
        FROM reservations
        JOIN items ON items.id = reservations.item_id
        WHERE reservations.member_id = ? AND reservations.day >= ?
        ORDER BY reservations.day ASC, reservations.start_time ASC
        """,
        (session["member_id"], date.today().isoformat()),
    ).fetchall()
    connection.close()
    bookings = []
    for row in rows:
        day = datetime.strptime(row["day"], "%Y-%m-%d").date()
        bookings.append(
            {
                "id": row["id"],
                "item_id": row["item_id"],
                "item_name": row["item_name"],
                "day": row["day"],
                "day_label": day.strftime("%A %-d %B"),
                "time_label": range_label(row["start_time"], row["end_time"]),
            }
        )
    return jsonify({"bookings": bookings})


def availability_slots(item_id, item_name, member_id, day):
    connection = get_db()
    rows = connection.execute(
        """
        SELECT reservations.start_time, reservations.end_time,
               reservations.member_id, members.name
        FROM reservations
        JOIN members ON members.id = reservations.member_id
        WHERE reservations.item_id = ? AND reservations.day = ?
        """,
        (item_id, day.isoformat()),
    ).fetchall()
    connection.close()

    slots = []
    for start, end, label in sessions_for_item(item_name):
        row = next(
            (
                booked
                for booked in rows
                if times_overlap(start, end, booked["start_time"], booked["end_time"])
            ),
            None,
        )
        if row:
            mine = row["member_id"] == member_id
            slots.append(
                {
                    "start": start,
                    "label": label,
                    "state": "taken",
                    "detail": "Booked by you" if mine else f"Booked by {row['name']}",
                    "high_demand": is_high_demand(item_name, day, start),
                }
            )
            continue
        slots.append(
            {
                "start": start,
                "label": label,
                "state": "free",
                "detail": "Open",
                "high_demand": is_high_demand(item_name, day, start),
            }
        )
    return slots


@app.get("/api/availability")
def api_availability():
    blocked = booking_error()
    if blocked:
        return blocked

    first_day, last_day = booking_window()
    chosen = parse_day(request.args.get("day", "")) or first_day
    if chosen < first_day or chosen > last_day:
        return jsonify({"error": "That day is outside the booking window."}), 400

    connection = get_db()
    items = connection.execute("SELECT id, name FROM items ORDER BY id").fetchall()
    connection.close()

    days = []
    current = first_day
    while current <= last_day:
        days.append(
            {
                "iso": current.isoformat(),
                "label": current.strftime("%a %-d %b"),
            }
        )
        current += timedelta(days=1)

    return jsonify(
        {
            "day": chosen.isoformat(),
            "day_label": chosen.strftime("%A %-d %B"),
            "days": days,
            "items": [
                {
                    **item_payload(item),
                    "session_hours": session_hours(item["name"]),
                    "slots": availability_slots(
                        item["id"], item["name"], session["member_id"], chosen
                    ),
                }
                for item in items
            ],
        }
    )


@app.get("/api/calendar")
def api_calendar():
    blocked = booking_error()
    if blocked:
        return blocked
    item = lookup_item(request.args.get("item_id", type=int))
    if item is None:
        return jsonify({"error": "That item was not found."}), 404

    first_day, last_day = booking_window()
    months = []
    year, month = first_day.year, first_day.month
    while (year, month) <= (last_day.year, last_day.month):
        months.append(
            {
                "title": date(year, month, 1).strftime("%B %Y"),
                "cells": month_cells(year, month, first_day, last_day),
            }
        )
        if month == 12:
            year, month = year + 1, 1
        else:
            month += 1

    return jsonify(
        {
            "item": item_payload(item),
            "months": months,
            "weekdays": WEEKDAYS,
            "last_day_label": last_day.strftime("%A %-d %B"),
        }
    )


@app.get("/api/day")
def api_day():
    blocked = booking_error()
    if blocked:
        return blocked
    item = lookup_item(request.args.get("item_id", type=int))
    chosen = parse_day(request.args.get("day", ""))
    first_day, last_day = booking_window()
    if item is None:
        return jsonify({"error": "That item was not found."}), 404
    if chosen is None or chosen < first_day or chosen > last_day:
        return jsonify({"error": "That day is outside the booking window."}), 400

    return jsonify(
        {
            "item": item_payload(item),
            "day": chosen.isoformat(),
            "day_label": chosen.strftime("%A %-d %B"),
            "session_hours": session_hours(item["name"]),
            "slots": slot_rows(item["id"], item["name"], session["member_id"], chosen),
        }
    )


@app.post("/api/book")
def api_book():
    blocked = booking_error()
    if blocked:
        return blocked
    payload = request.get_json(silent=True) or {}
    item = lookup_item(payload.get("item_id"))
    chosen = parse_day(payload.get("day", ""))
    start = payload.get("start_time", "")
    sessions = session_by_start(item["name"]) if item is not None else {}
    if item is None or chosen is None or start not in sessions:
        return jsonify({"error": "That booking request is not valid."}), 400

    end = sessions[start][1]
    connection = get_db()
    own = connection.execute(
        """
        SELECT start_time, end_time FROM reservations
        WHERE member_id = ? AND item_id = ? AND day = ?
        """,
        (session["member_id"], item["id"], chosen.isoformat()),
    ).fetchall()
    existing = connection.execute(
        """
        SELECT start_time, end_time FROM reservations
        WHERE item_id = ? AND day = ?
        """,
        (item["id"], chosen.isoformat()),
    ).fetchall()
    connection.close()

    if any(times_overlap(start, end, row["start_time"], row["end_time"]) for row in existing):
        return jsonify({"error": "That session is already booked."}), 409

    message = booking_block_reason(
        item["name"],
        chosen,
        start,
        [(row["start_time"], row["end_time"]) for row in own],
        datetime.now(),
    )
    if message:
        return jsonify({"error": message}), 400

    connection = get_db()
    try:
        connection.execute(
            """
            INSERT INTO reservations (member_id, item_id, day, start_time, end_time)
            VALUES (?, ?, ?, ?, ?)
            """,
            (session["member_id"], item["id"], chosen.isoformat(), start, end),
        )
        connection.commit()
    except sqlite3.IntegrityError:
        connection.close()
        return jsonify({"error": "That session is already booked."}), 409
    connection.close()
    return jsonify({"ok": True})


@app.post("/api/cancel")
def api_cancel():
    blocked = booking_error()
    if blocked:
        return blocked
    reservation_id = (request.get_json(silent=True) or {}).get("reservation_id")
    connection = get_db()
    row = connection.execute(
        """
        SELECT id, day, member_id
        FROM reservations
        WHERE id = ?
        """,
        (reservation_id,),
    ).fetchone()
    if row is None or row["member_id"] != session["member_id"]:
        connection.close()
        return jsonify({"error": "That booking cannot be cancelled."}), 403
    connection.execute("DELETE FROM reservations WHERE id = ?", (row["id"],))
    connection.commit()
    connection.close()
    return jsonify({"ok": True, "day": row["day"]})


@app.route("/api/<path:rest>")
def api_missing(rest):
    return jsonify({"error": "Not found"}), 404


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def spa(path):
    if not DIST.exists():
        return "The React app has not been built yet.", 503
    file_path = DIST / path
    if path and file_path.is_file():
        suffix = file_path.suffix.lower()
        cacheable = path.startswith("assets/") or suffix in {
            ".jpg",
            ".jpeg",
            ".png",
            ".webp",
            ".svg",
            ".ico",
            ".ttf",
            ".woff",
            ".woff2",
        }
        return send_from_directory(DIST, path, max_age=86400 if cacheable else None)
    return send_from_directory(DIST, "index.html")


if __name__ == "__main__":
    init_db()
    app.run(
        debug=os.environ.get("FLASK_DEBUG") == "1",
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
    )
