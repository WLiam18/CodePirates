"""Email-bound invitations and explicit workspace staff grants."""
import hashlib
import secrets
import time
from typing import NamedTuple

from fastapi import HTTPException

from .store import sql

ACCOUNT_ROLE = "CASE WHEN d.id IS NOT NULL THEN u.role ELSE COALESCE(g.role, 'candidate') END"
GRANT_JOIN = "LEFT JOIN staff_grants g ON g.user_id = u.id AND g.workspace_id = u.workspace_id"
ACTIVE_ISSUER = """
    (role = 'admin' OR EXISTS (
        SELECT 1
        FROM users u
        LEFT JOIN demo_workspaces d ON d.id = u.workspace_id
        LEFT JOIN staff_grants g ON g.user_id = u.id AND g.workspace_id = u.workspace_id
        WHERE u.id = staff_invitations.issuer_id AND u.workspace_id = staff_invitations.workspace_id
          AND ((d.id IS NOT NULL AND u.role = 'admin') OR g.role = 'admin')
    ))
"""


class Membership(NamedTuple):
    workspace_id: str
    workspace: str
    role: str
    demo: bool


def invitation_error():
    return HTTPException(400, "This staff invitation has expired, was used, or belongs to a different email.")


def mint(connection, workspace_id, email, role, issuer_id, seconds):
    token = secrets.token_urlsafe(32)
    signature = hashlib.sha256(token.encode()).hexdigest()
    expires = int(time.time()) + seconds
    connection.execute(sql("""
        DELETE FROM staff_invitations WHERE workspace_id = ? AND email = ? AND role = ? AND claimed = 0
    """), (workspace_id, email, role))
    connection.execute(sql("""
        INSERT INTO staff_invitations (token, workspace_id, email, role, issuer_id, expires)
        VALUES (?, ?, ?, ?, ?, ?)
    """), (signature, workspace_id, email, role, issuer_id, expires))
    return token, signature, expires


def claim(connection, signature, email):
    row = connection.execute(sql(f"""
        UPDATE staff_invitations
        SET claimed = 1
        WHERE token = ? AND email = ? AND expires > ? AND claimed = 0
          AND {ACTIVE_ISSUER}
        RETURNING workspace_id, role
    """), (signature, email, int(time.time()))).fetchone()
    if not row:
        raise invitation_error()
    workspace_id, role = row
    workspace, demo = connection.execute(sql("""
        SELECT w.name, d.id FROM workspaces w LEFT JOIN demo_workspaces d ON d.id = w.id WHERE w.id = ?
    """), (workspace_id,)).fetchone()
    return Membership(workspace_id, workspace, role, bool(demo))


def pending(connection, signature, email, now):
    return connection.execute(sql(f"""
        SELECT 1 FROM staff_invitations WHERE token = ? AND email = ?
          AND claimed = 0 AND expires > ? AND {ACTIVE_ISSUER}
    """), (signature, email, now)).fetchone()


def grant(connection, user_id, membership):
    connection.execute(sql("""
        INSERT INTO staff_grants (user_id, workspace_id, role) VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET workspace_id = excluded.workspace_id, role = excluded.role
    """), (user_id, membership.workspace_id, membership.role))
