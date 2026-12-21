import os
import sqlite3

from flask import Flask, g, jsonify, render_template, request

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "books.db")
STATUSES = ("want", "reading", "done")
SEED = [
    ("Piranesi", "Susanna Clarke", "done", 5),
    ("The Dispossessed", "Ursula K. Le Guin", "reading", 0),
    ("Braiding Sweetgrass", "Robin Wall Kimmerer", "want", 0),
    ("Pachinko", "Min Jin Lee", "want", 0),
]

app = Flask(__name__)


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    con = sqlite3.connect(DB)
    with open(os.path.join(BASE, "schema.sql")) as f:
        con.executescript(f.read())
    if con.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0:
        con.executemany(
            "INSERT INTO books (title, author, status, rating) VALUES (?, ?, ?, ?)", SEED
        )
    con.commit()
    con.close()


def fetch_book(db, book_id):
    row = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    return dict(row) if row else None


@app.route("/")
def index():
    return render_template("index.html")


# adding and sowing books via api 
@app.route("/api/books", methods=["GET", "POST"])
def books():
    db = get_db()
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        title = str(data.get("title", "")).strip()
        author = str(data.get("author", "")).strip()
        status = data.get("status", "want")
        if not title:
            return jsonify(error="Please enter a title"), 400
        if status not in STATUSES:
            return jsonify(error="Invalid status"), 400
        cur = db.execute(
            "INSERT INTO books (title, author, status) VALUES (?, ?, ?)",
            (title, author, status),
        )
        db.commit()
        return jsonify(fetch_book(db, cur.lastrowid)), 201
    rows = db.execute("SELECT * FROM books ORDER BY id DESC").fetchall()
    return jsonify([dict(r) for r in rows])


@app.route("/api/books/<int:book_id>", methods=["PATCH", "DELETE"])
def book(book_id):
    db = get_db()
    current = fetch_book(db, book_id)
    if current is None:
        return jsonify(error="Book not found"), 404
    if request.method == "DELETE":
        db.execute("DELETE FROM books WHERE id = ?", (book_id,))
        db.commit()
        return jsonify(ok=True)
    data = request.get_json(silent=True) or {}
    status = data.get("status", current["status"])
    rating = data.get("rating", current["rating"])
    if status not in STATUSES:
        return jsonify(error="Invalid status"), 400
    if not isinstance(rating, int) or not 0 <= rating <= 5:
        return jsonify(error="Rating must be 0 to 5"), 400
    db.execute("UPDATE books SET status = ?, rating = ? WHERE id = ?", (status, rating, book_id))
    db.commit()
    return jsonify(fetch_book(db, book_id))


init_db()
