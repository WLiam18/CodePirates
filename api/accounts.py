import hashlib
import os
import re
import secrets
import time
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Request, Response
from pwdlib import PasswordHash
from pydantic import BaseModel, Field, field_validator

from .store import db, sql

router = APIRouter(prefix="/v1")
KEY = "proofloop_account"
SESSION_SECONDS = 14 * 86400
PASSWORDS = PasswordHash.recommended()
DUMMY_PASSWORD = PASSWORDS.hash(secrets.token_urlsafe())
AdminKey = Annotated[str | None, Header(alias="X-Workspace-Key")]


def normalized_email(value):
    email = value.strip().casefold()
    if len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise ValueError("Enter a valid email address.")
    return email


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def limit(request, label, maximum, seconds=300):
    ip = request.headers.get("X-ProofLoop-Client") or (request.client.host if request.client else "unknown")
    key = digest(f"{label}:{ip}")
    now = int(time.time())
    with db() as connection:
        hits = connection.execute(sql("""
            INSERT INTO request_limits (id, until, hits) VALUES (?, ?, 1)
            ON CONFLICT (id) DO UPDATE SET
                hits = CASE WHEN request_limits.until <= ? THEN 1 ELSE request_limits.hits + 1 END,
                until = CASE WHEN request_limits.until <= ? THEN excluded.until ELSE request_limits.until END
            RETURNING hits
        """), (key, now + seconds, now, now)).fetchone()[0]
        if secrets.randbelow(128) == 0:
            connection.execute(sql("DELETE FROM request_limits WHERE until <= ?"), (now,))
    if hits > maximum:
        raise HTTPException(429, "Too many attempts. Try again in a few minutes.")


class Login(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)
    email_format = field_validator("email")(normalized_email)


class Signup(Login):
    password: str = Field(min_length=12, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    workspace: str = Field(default="", max_length=100)
    invitation: str = Field(default="", max_length=100)

    @field_validator("name")
    @classmethod
    def nonempty_name(cls, value):
        if not value.strip():
            raise ValueError("Enter your name.")
        return value.strip()


class Invitation(BaseModel):
    email: str = Field(max_length=254)
    email_format = field_validator("email")(normalized_email)

class AvatarPreference(BaseModel):
    avatar: Literal["round-glasses", "beanie", "curly", "headphones", "fringe", "ponytail", "wavy", "star-glasses"] | None


def user_view(row):
    return dict(zip(("id", "name", "email", "role", "workspace_id", "workspace", "avatar"), row))


def current(request):
    token = request.cookies.get(KEY, "")
    if not token or len(token) > 100:
        return None
    with db() as connection:
        row = connection.execute(sql("""
            SELECT u.id, u.name, u.email, u.role, w.id, w.name, p.avatar
            FROM account_sessions s JOIN users u ON u.id = s.user_id
            JOIN workspaces w ON w.id = u.workspace_id
            LEFT JOIN account_profiles p ON p.user_id = u.id
            WHERE s.token = ? AND s.expires > ?
        """), (digest(token), int(time.time()))).fetchone()
    return user_view(row) if row else None


def require(request, admin=False):
    user = current(request)
    if not user:
        raise HTTPException(401, "Sign in to your workspace to continue.")
    if admin and user["role"] != "admin":
        raise HTTPException(403, "Only workspace administrators can do this.")
    return user


def issue(connection, request, response, user_id):
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    previous = request.cookies.get(KEY)
    if previous:
        connection.execute(sql("DELETE FROM account_sessions WHERE token = ?"), (digest(previous),))
    connection.execute(sql("DELETE FROM account_sessions WHERE expires <= ? AND user_id = ?"), (now, user_id))
    connection.execute(sql("INSERT INTO account_sessions (token, user_id, expires) VALUES (?, ?, ?)"),
                       (digest(token), user_id, now + SESSION_SECONDS))
    response.set_cookie(KEY, token, max_age=SESSION_SECONDS, httponly=True, samesite="lax",
                        secure=bool(os.getenv("PROOFLOOP_PROXY_TOKEN")) or request.url.scheme == "https")


@router.post("/account/signup", status_code=201)
def signup(payload: Signup, request: Request, response: Response):
    limit(request, "signup", 8)
    workspace = payload.workspace.strip()
    if not payload.invitation and not workspace:
        raise HTTPException(422, "Enter a workspace name.")
    password_hash = PASSWORDS.hash(payload.password)
    user_id = uuid.uuid4().hex
    with db() as connection:
        if payload.invitation:
            token_hash = digest(payload.invitation)
            invitation = connection.execute(sql("""
                UPDATE team_invitations SET claimed = 1
                WHERE token = ? AND email = ? AND expires > ? AND claimed = 0
                RETURNING workspace_id
            """), (token_hash, payload.email, int(time.time()))).fetchone()
            if not invitation:
                raise HTTPException(400, "This invitation is unavailable or was sent to a different email.")
            workspace_id = invitation[0]
            workspace = connection.execute(sql("SELECT name FROM workspaces WHERE id = ?"), (workspace_id,)).fetchone()[0]
            role = "evaluator"
        else:
            workspace_id = uuid.uuid4().hex
            connection.execute(sql("INSERT INTO workspaces (id, name) VALUES (?, ?)"), (workspace_id, workspace))
            role = "admin"
        inserted = connection.execute(sql("""
            INSERT INTO users (id, workspace_id, role, email, name, password_hash)
            VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING
        """), (user_id, workspace_id, role, payload.email, payload.name, password_hash)).rowcount
        if not inserted:
            raise HTTPException(409, "This email already has an account. Sign in to continue.")
        issue(connection, request, response, user_id)
    return user_view((user_id, payload.name, payload.email, role, workspace_id, workspace, None))


@router.post("/account/login")
def login(payload: Login, request: Request, response: Response):
    limit(request, "login", 20)
    with db() as connection:
        row = connection.execute(sql("""
            SELECT u.id, u.name, u.email, u.role, w.id, w.name, p.avatar, u.password_hash
            FROM users u JOIN workspaces w ON w.id = u.workspace_id
            LEFT JOIN account_profiles p ON p.user_id = u.id WHERE u.email = ?
        """), (payload.email,)).fetchone()
    valid = PASSWORDS.verify(payload.password, row[-1] if row else DUMMY_PASSWORD)
    if not row or not valid:
        raise HTTPException(401, "Email or password is incorrect.")
    with db() as connection:
        issue(connection, request, response, row[0])
    return user_view(row[:-1])


@router.get("/account")
def profile(request: Request):
    return require(request)


@router.put("/account/avatar")
def set_avatar(payload: AvatarPreference, request: Request):
    user = require(request)
    with db() as connection:
        if payload.avatar is None:
            connection.execute(sql("DELETE FROM account_profiles WHERE user_id = ?"), (user["id"],))
        else:
            connection.execute(sql("""
                INSERT INTO account_profiles (user_id, avatar) VALUES (?, ?)
                ON CONFLICT (user_id) DO UPDATE SET avatar = excluded.avatar
            """), (user["id"], payload.avatar))
    return {**user, "avatar": payload.avatar}


@router.post("/account/logout", status_code=204)
def logout(request: Request, response: Response):
    token = request.cookies.get(KEY)
    if token:
        with db() as connection:
            connection.execute(sql("DELETE FROM account_sessions WHERE token = ?"), (digest(token),))
    response.delete_cookie(KEY, secure=bool(os.getenv("PROOFLOOP_PROXY_TOKEN")) or request.url.scheme == "https",
                           httponly=True, samesite="lax")


@router.get("/team")
def team(request: Request):
    owner = require(request, admin=True)
    with db() as connection:
        return [{"name": name, "email": email, "role": role} for name, email, role in connection.execute(
            sql("SELECT name, email, role FROM users WHERE workspace_id = ? ORDER BY role, name"),
            (owner["workspace_id"],))]


@router.post("/team/invitations", status_code=201)
def invite(payload: Invitation, request: Request):
    owner = require(request, admin=True)
    limit(request, "team-" + owner["workspace_id"], 30)
    token = secrets.token_urlsafe(32)
    expires = int(time.time()) + 7 * 86400
    with db() as connection:
        if connection.execute(sql("SELECT 1 FROM users WHERE email = ?"), (payload.email,)).fetchone():
            raise HTTPException(409, "This email already has a ProofLoop account.")
        connection.execute(sql("DELETE FROM team_invitations WHERE workspace_id = ? AND email = ? AND claimed = 0"),
                           (owner["workspace_id"], payload.email))
        connection.execute(sql("INSERT INTO team_invitations (token, workspace_id, email, expires) VALUES (?, ?, ?, ?)"),
                           (digest(token), owner["workspace_id"], payload.email, expires))
    return {"token": token, "expires": expires}
