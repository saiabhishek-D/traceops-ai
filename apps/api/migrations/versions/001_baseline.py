from pathlib import Path

from alembic import op
from sqlalchemy import inspect


revision = "001_baseline"
down_revision = None
branch_labels = None
depends_on = None

tables = {"app_users", "sessions", "monitors", "check_results", "incidents", "incident_events"}


def upgrade() -> None:
    existing = set(inspect(op.get_bind()).get_table_names())
    if tables <= existing:
        return
    if tables & existing:
        raise RuntimeError("The original schema is only partially present")
    candidates = [parent / "db/001_initial.sql" for parent in Path(__file__).resolve().parents]
    source = next(path for path in candidates if path.is_file())
    # The baseline statements contain neither quoted semicolons nor procedure bodies.
    for statement in source.read_text(encoding="utf-8").split(";"):
        if statement.strip() not in {"", "BEGIN", "COMMIT"}:
            op.get_bind().exec_driver_sql(statement)


def downgrade() -> None:
    raise RuntimeError("Restore a database backup to remove the baseline")
