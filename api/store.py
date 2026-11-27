import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .catalog import TEMPLATES

DATABASE_URL = os.getenv("DATABASE_URL") or ""
SQLITE_PATH = Path(os.getenv("SQLITE_PATH", "data/proofloop.sqlite3"))

@contextmanager
def db():
    if DATABASE_URL:
        import psycopg
        with psycopg.connect(DATABASE_URL) as connection:
            yield connection
        return

    SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(SQLITE_PATH, timeout=10)
    try:
        connection.execute("PRAGMA busy_timeout = 10000")
        with connection:
            yield connection
    finally:
        connection.close()

def sql(query):
    return query.replace("?", "%s") if DATABASE_URL else query

def initialize():
    with db() as connection:
        connection.execute("CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, data TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)")
        for challenge in TEMPLATES:
            connection.execute(sql("INSERT INTO challenges (id, data) VALUES (?, ?) ON CONFLICT (id) DO NOTHING"),
                               (challenge["id"], json.dumps(challenge)))

def collection(table):
    with db() as connection:
        return [json.loads(row[0]) for row in connection.execute(f"SELECT data FROM {table}").fetchall()]

def get(table, key):
    with db() as connection:
        columns = "data, revision" if table == "sessions" else "data"
        row = connection.execute(sql(f"SELECT {columns} FROM {table} WHERE id = ?"), (key,)).fetchone()
    if row is None:
        return None
    data = json.loads(row[0])
    if table == "sessions":
        data["_revision"] = row[1]
    return data

def write_challenge(record):
    with db() as connection:
        connection.execute(sql("INSERT INTO challenges (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data"),
                           (record["id"], json.dumps(record)))

def create_session(record):
    with db() as connection:
        connection.execute(sql("INSERT INTO sessions (id, data) VALUES (?, ?)"),
                           (record["id"], json.dumps(record)))
    record["_revision"] = 0

def save_session(record):
    revision = record["_revision"]
    payload = {key: value for key, value in record.items() if key != "_revision"}
    with db() as connection:
        changed = connection.execute(sql("UPDATE sessions SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?"),
                                     (json.dumps(payload), record["id"], revision)).rowcount
    if changed:
        record["_revision"] += 1
    return bool(changed)
