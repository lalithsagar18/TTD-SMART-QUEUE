"""Settings on a host like Vercel: no disk that lasts, and a proxy in front."""

import pytest

from app import config

DATABASE = "postgresql://demo:a-long-database-password@db.example.test/ttd"


@pytest.fixture(autouse=True)
def hosted(monkeypatch):
    monkeypatch.setattr(config, "load_dotenv", lambda *_: None)
    for name in ("DATABASE_URL", "SECRET_KEY", "TRUSTED_PROXY_HOPS"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DEMO_MODE", "true")


def test_demo_key_stays_the_same_across_starts(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", DATABASE)
    first, second = config.load_config(), config.load_config()
    assert len(first.secret_key) >= 32
    assert first.secret_key == second.secret_key
    assert "a-long-database-password" not in first.secret_key
    assert first.proxy_hops == 1


def test_missing_database_is_said_plainly():
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        config.load_config()


def test_real_mode_still_needs_its_own_key(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", DATABASE)
    monkeypatch.setenv("DEMO_MODE", "false")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        config.load_config()
