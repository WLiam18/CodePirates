"""Aggregate platform activity without returning client or candidate records."""

from datetime import datetime, timedelta, timezone

from . import staff, store

REPORT_OFFSET = timedelta(hours=5, minutes=30)
REPORT_ZONE = timezone(REPORT_OFFSET)


def workspace_totals(connection, now):
    rows = connection.execute(store.sql("""
        SELECT w.id, w.name, c.organization, c.created,
               (SELECT COUNT(*) FROM staff_grants g WHERE g.workspace_id = w.id AND g.role = 'admin'),
               (SELECT COUNT(*) FROM staff_grants g WHERE g.workspace_id = w.id AND g.role = 'evaluator'),
               (SELECT COUNT(*) FROM training_cohorts t WHERE t.workspace_id = w.id),
               (SELECT COUNT(*) FROM drives d WHERE d.workspace_id = w.id
                AND NOT EXISTS (SELECT 1 FROM training_rounds t WHERE t.drive_id = d.id)
                AND NOT EXISTS (SELECT 1 FROM individual_assessments i WHERE i.drive_id = d.id)),
               (SELECT MAX(si.expires) FROM staff_invitations si
                WHERE si.workspace_id = w.id AND si.role = 'admin' AND si.claimed = 0 AND si.expires > ?)
        FROM client_workspaces c JOIN workspaces w ON w.id = c.workspace_id
        ORDER BY c.created DESC, w.id
    """), (now,))
    return [
        dict(id=key, name=name, organization=organization, created=created, has_admin=bool(admins),
             administrators=admins, evaluators=evaluators, cohorts=cohorts, placements=placements,
             invite_expires=expiry)
        for key, name, organization, created, admins, evaluators, cohorts, placements, expiry in rows
    ]


def account_totals(connection):
    rows = connection.execute(f"""
        SELECT {staff.ACCOUNT_ROLE} AS role, COUNT(*), COUNT(gi.user_id)
        FROM users u LEFT JOIN demo_workspaces d ON d.id = u.workspace_id
        {staff.GRANT_JOIN}
        LEFT JOIN google_identities gi ON gi.user_id = u.id
        WHERE d.id IS NULL
        GROUP BY 1
    """)
    counts = {role: {"accounts": 0, "google_linked": 0} for role in ("candidate", "evaluator", "admin")}
    counts.update({role: {"accounts": size, "google_linked": google} for role, size, google in rows})
    return counts


def assessment_activity(connection, now, days=14):
    end = datetime.fromtimestamp(now, REPORT_ZONE).replace(hour=0, minute=0, second=0, microsecond=0)
    start = end - timedelta(days=days - 1)
    if store.DATABASE_URL:
        epoch = "CAST(FLOOR(CAST(s.data::jsonb->>'started' AS DOUBLE PRECISION)) AS BIGINT)"
        stage = "s.data::jsonb->>'stage'"
        real = "COALESCE(s.data::jsonb->>'synthetic', 'false') = 'false'"
    else:
        epoch = "CAST(json_extract(s.data, '$.started') AS INTEGER)"
        stage = "json_extract(s.data, '$.stage')"
        real = "COALESCE(json_extract(s.data, '$.synthetic'), 0) = 0"

    rows = connection.execute(store.sql(f"""
        WITH attempts AS (
            SELECT {epoch} AS started, {stage} AS stage
            FROM sessions s
            LEFT JOIN session_workspaces sw ON sw.session_id = s.id
            LEFT JOIN demo_workspaces scoped_demo ON scoped_demo.id = sw.workspace_id
            LEFT JOIN candidate_attempts ca ON ca.session_id = s.id
            LEFT JOIN users u ON u.id = ca.user_id
            LEFT JOIN demo_workspaces account_demo ON account_demo.id = u.workspace_id
            WHERE scoped_demo.id IS NULL AND account_demo.id IS NULL AND {real}
        )
        SELECT (started + ?) / 86400 AS day, COUNT(*),
               SUM(CASE WHEN stage = 'complete' THEN 1 ELSE 0 END)
        FROM attempts WHERE started >= ? AND started <= ?
        GROUP BY 1
    """), (int(REPORT_OFFSET.total_seconds()), int(start.timestamp()), now))
    counts = {day: (began, completed) for day, began, completed in rows}
    first_bucket = (int(start.timestamp()) + int(REPORT_OFFSET.total_seconds())) // 86400
    activity = []
    for day in range(days):
        began, completed = counts.get(first_bucket + day, (0, 0))
        activity.append(dict(date=(start + timedelta(days=day)).date().isoformat(),
                             started=began, completed=completed))
    return activity
