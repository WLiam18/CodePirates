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
        connection.execute("CREATE TABLE IF NOT EXISTS race_rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)")
        connection.execute("CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS demo_workspaces (id TEXT PRIMARY KEY REFERENCES workspaces(id), token TEXT UNIQUE NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, role TEXT NOT NULL, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS account_profiles (user_id TEXT PRIMARY KEY REFERENCES users(id), avatar TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS account_sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires BIGINT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS team_invitations (token TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, email TEXT NOT NULL, expires BIGINT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0)")
        connection.execute("CREATE TABLE IF NOT EXISTS request_limits (id TEXT PRIMARY KEY, until BIGINT NOT NULL, hits INTEGER NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS workspace_challenges (workspace_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (workspace_id, id))")
        connection.execute("CREATE TABLE IF NOT EXISTS drives (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, name TEXT NOT NULL, opens BIGINT NOT NULL, closes BIGINT NOT NULL, challenges TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS individual_assessments (drive_id TEXT PRIMARY KEY)")
        connection.execute("CREATE INDEX IF NOT EXISTS drives_workspace ON drives (workspace_id, opens)")
        connection.execute("CREATE TABLE IF NOT EXISTS drive_invites (code TEXT PRIMARY KEY, drive_id TEXT NOT NULL, candidate TEXT NOT NULL, challenge_id TEXT NOT NULL, session_id TEXT UNIQUE)")
        connection.execute("CREATE INDEX IF NOT EXISTS drive_invites_drive ON drive_invites (drive_id)")
        connection.execute("CREATE TABLE IF NOT EXISTS session_workspaces (session_id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, drive_id TEXT NOT NULL)")
        connection.execute("CREATE TABLE IF NOT EXISTS candidate_attempts (session_id TEXT PRIMARY KEY REFERENCES sessions(id), user_id TEXT NOT NULL REFERENCES users(id))")
        connection.execute("CREATE INDEX IF NOT EXISTS candidate_attempts_user ON candidate_attempts (user_id)")
        connection.execute("CREATE INDEX IF NOT EXISTS session_workspaces_owner ON session_workspaces (workspace_id, drive_id)")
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
        insert_session(connection, record)
    record["_revision"] = 0

def insert_session(connection, record):
    connection.execute(sql("INSERT INTO sessions (id, data) VALUES (?, ?)"),
                       (record["id"], json.dumps(record)))

def evaluation_records(workspace_id, drive_id=None):
    query = "SELECT sessions.data, sessions.revision FROM sessions LEFT JOIN session_workspaces scope ON scope.session_id = sessions.id WHERE "
    params = []
    if workspace_id is None:
        query += "scope.workspace_id IS NULL"
    else:
        query += "scope.workspace_id = ?"
        params.append(workspace_id)
    if drive_id:
        query += " AND scope.drive_id = ?"
        params.append(drive_id)
    with db() as connection:
        return [{**json.loads(data), "_revision": revision} for data, revision in connection.execute(sql(query), params)]

def session_workspace(session_id):
    with db() as connection:
        row = connection.execute(sql("SELECT workspace_id FROM session_workspaces WHERE session_id = ?"), (session_id,)).fetchone()
    return row[0] if row else None

def candidate_records(user_id):
    with db() as connection:
        rows = connection.execute(sql("""
            SELECT s.data, s.revision FROM candidate_attempts a JOIN sessions s ON s.id = a.session_id
            WHERE a.user_id = ?
        """), (user_id,))
        return [{**json.loads(data), "_revision": revision} for data, revision in rows]

def create_candidate_attempt(record, workspace_id, user_id):
    with db() as connection:
        # Lock the account while checking for a resumable attempt and inserting its replacement.
        connection.execute(sql("UPDATE users SET name = name WHERE id = ?"), (user_id,))
        rows = connection.execute(sql("""
            SELECT s.data FROM candidate_attempts a JOIN sessions s ON s.id = a.session_id WHERE a.user_id = ?
        """), (user_id,))
        for (data,) in rows:
            existing = json.loads(data)
            if (existing["challenge"]["id"] == record["challenge"]["id"] and existing["stage"] in ("build", "debug")
                    and existing["deadline"] > record["started"]):
                return existing
        insert_session(connection, record)
        connection.execute(sql("INSERT INTO session_workspaces (session_id, workspace_id, drive_id) VALUES (?, ?, '')"),
                           (record["id"], workspace_id))
        connection.execute(sql("INSERT INTO candidate_attempts (session_id, user_id) VALUES (?, ?)"), (record["id"], user_id))
    return record

def workspace_challenges(workspace_id):
    records = {challenge["id"]: {**challenge, "published": True} for challenge in TEMPLATES}
    with db() as connection:
        for key, data in connection.execute(sql("SELECT id, data FROM workspace_challenges WHERE workspace_id = ?"), (workspace_id,)):
            records[key] = json.loads(data)
    return records

def write_workspace_challenge(workspace_id, record):
    with db() as connection:
        connection.execute(sql("INSERT INTO workspace_challenges (workspace_id, id, data) VALUES (?, ?, ?) ON CONFLICT (workspace_id, id) DO UPDATE SET data = excluded.data"),
                           (workspace_id, record["id"], json.dumps(record)))

def save_session(record):
    revision = record["_revision"]
    payload = {key: value for key, value in record.items() if key != "_revision"}
    with db() as connection:
        changed = connection.execute(sql("UPDATE sessions SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?"),
                                     (json.dumps(payload), record["id"], revision)).rowcount
    if changed:
        record["_revision"] += 1
    return bool(changed)
