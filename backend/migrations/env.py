"""Alembic environment. The app passes the database address in; the command line reads it from .env."""

from alembic import context

from app import models  # noqa: F401  (registers the tables)
from app.config import database_url_from_env
from app.db import Base, make_engine

url = context.config.get_main_option("sqlalchemy.url") or database_url_from_env()
engine = make_engine(url)

with engine.connect() as connection:
    # batch mode lets SQLite, which cannot alter columns, follow the same migrations as Postgres
    context.configure(connection=connection, target_metadata=Base.metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()

engine.dispose()
