"""Create or update a staff or control room account.

    python -m app.manage CTRL-001 admin "Control room"

The password is asked for, not typed on the command line.
"""

from __future__ import annotations

import argparse
import getpass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import load_config
from .db import make_engine
from .models import Account, LoginSession
from .security import hash_password
from .server import migrate


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or update a staff or control room account.")
    parser.add_argument("login_id")
    parser.add_argument("role", choices=("staff", "admin"))
    parser.add_argument("name")
    args = parser.parse_args()

    password = getpass.getpass("Password (10 or more characters): ")
    if len(password) < 10:
        raise SystemExit("Use at least 10 characters.")
    if password != getpass.getpass("Type it again: "):
        raise SystemExit("The two passwords are different.")

    config = load_config()
    migrate(config.database_url)
    login_id = args.login_id.strip().upper()
    with Session(make_engine(config.database_url)) as db:
        account = db.scalar(select(Account).where(Account.login_id == login_id))
        if account is None:
            account = Account(login_id=login_id, role=args.role, name=args.name)
            db.add(account)
        account.role, account.name, account.password_hash, account.active = args.role, args.name, hash_password(password), True
        db.flush()
        db.execute(delete(LoginSession).where(LoginSession.account_id == account.id))  # a new password ends old sign-ins
        db.commit()
    print(f"{login_id} can now sign in as {args.role}.")


if __name__ == "__main__":
    main()
