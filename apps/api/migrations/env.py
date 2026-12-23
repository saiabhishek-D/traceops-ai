from alembic import context
from sqlalchemy import text

from traceops.db import engine
from traceops.models import Base


if context.is_offline_mode():
    raise RuntimeError("Use online migrations with DATABASE_URL")

with engine().begin() as connection:
    connection.execute(text("SELECT pg_advisory_xact_lock(73911221)"))
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
