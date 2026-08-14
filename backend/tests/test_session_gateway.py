import sqlite3
import uuid

from fastapi.testclient import TestClient

from careerdesk.core.config import get_settings
from careerdesk.platform.http.request_trust import WRITE_REQUEST_HEADER


def _server_env(monkeypatch, tmp_path) -> None:
    monkeypatch.setenv("APP_RUNTIME_MODE", "server")
    monkeypatch.setenv("APP_DEBUG", "false")
    monkeypatch.setenv("APP_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("APP_LOG_DIR", str(tmp_path / "logs"))
    monkeypatch.setenv("APP_ALLOWED_HOSTS", "careerdesk.example.com")
    monkeypatch.setenv("APP_ALLOWED_ORIGINS", "https://careerdesk.example.com")
    monkeypatch.setenv("APP_GATEWAY_AUTH_SECRET", "internal-gateway-secret")
    monkeypatch.setenv("APP_DEV_FAKE_USER", "")
    monkeypatch.setenv("APP_EMBEDDED_GATEWAY_USERNAME", "teemo")
    monkeypatch.setenv("APP_EMBEDDED_GATEWAY_PASSWORD", "a-strong-deployment-password")
    get_settings.cache_clear()


def _trusted_write() -> dict[str, str]:
    return {
        WRITE_REQUEST_HEADER: "1",
        "Origin": "https://careerdesk.example.com",
        "Sec-Fetch-Site": "same-origin",
    }


def test_application_login_replaces_basic_prompt_and_protects_api(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    try:
        with TestClient(create_app(), base_url="https://careerdesk.example.com") as client:
            page = client.get("/")
            protected = client.get("/api/settings")
            forged = client.get(
                "/api/settings",
                headers={
                    "Remote-User": "teemo",
                    "X-Gateway-Auth": "internal-gateway-secret",
                },
            )
    finally:
        get_settings.cache_clear()

    assert page.status_code == 200
    assert "www-authenticate" not in page.headers
    assert protected.status_code == forged.status_code == 401
    assert "www-authenticate" not in protected.headers
    assert protected.json()["code"] == "authentication_required"
    assert uuid.UUID(protected.json()["request_id"]).version == 4


def test_owner_login_sets_secure_cookie_and_unlocks_trusted_identity(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    try:
        with TestClient(create_app(), base_url="https://careerdesk.example.com") as client:
            rejected = client.post(
                "/api/auth/login",
                headers=_trusted_write(),
                json={"username": "teemo", "password": "wrong-password"},
            )
            accepted = client.post(
                "/api/auth/login",
                headers=_trusted_write(),
                json={"username": "teemo", "password": "a-strong-deployment-password"},
            )
            unlocked = client.get("/api/settings")
            session = client.get("/api/auth/session")
            logged_out = client.post("/api/auth/logout", headers=_trusted_write())
            after_logout = client.get("/api/settings")
    finally:
        get_settings.cache_clear()

    assert rejected.status_code == 401
    assert rejected.json()["code"] == "invalid_credentials"
    assert "set-cookie" not in rejected.headers
    assert accepted.status_code == 200
    assert accepted.json() == {"authenticated": True, "kind": "owner"}
    cookie = accepted.headers["set-cookie"]
    assert "careerdesk_session=" in cookie
    assert "HttpOnly" in cookie
    assert "Secure" in cookie
    assert "SameSite=lax" in cookie
    assert "Max-Age" not in cookie
    assert unlocked.status_code == 200
    assert session.json() == {"authenticated": True, "kind": "owner"}
    assert logged_out.json() == {"authenticated": False, "kind": None, "cleanup": None}
    assert after_logout.status_code == 401


def test_owner_login_throttles_repeated_failures_without_leaking_account_state(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    try:
        with TestClient(create_app(), base_url="https://careerdesk.example.com") as client:
            responses = [
                client.post(
                    "/api/auth/login",
                    headers=_trusted_write(),
                    json={"username": "teemo", "password": f"wrong-password-{attempt}"},
                )
                for attempt in range(6)
            ]
    finally:
        get_settings.cache_clear()

    assert [response.status_code for response in responses] == [401, 401, 401, 401, 401, 429]
    assert {response.json()["detail"] for response in responses[:5]} == {
        "用户名或密码不正确。"
    }
    assert responses[-1].json()["code"] == "login_throttled"


def test_guest_entry_is_isolated_and_logout_purges_business_rows(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    try:
        with TestClient(create_app(), base_url="https://careerdesk.example.com") as client:
            entered = client.post("/api/auth/guest", headers=_trusted_write(), json={})
            assert entered.status_code == 200
            session = client.get("/api/auth/session")
            created = client.post(
                "/api/timeline/applications",
                headers=_trusted_write(),
                json={"company": "访客公司", "position": "访客岗位"},
            )
            with sqlite3.connect(tmp_path / "data" / "auth.db") as connection:
                guest_user_id = connection.execute(
                    "SELECT user_id FROM guest_workspaces"
                ).fetchone()[0]
            logged_out = client.post("/api/auth/logout", headers=_trusted_write())
            after_logout = client.get("/api/timeline/board")
        with sqlite3.connect(tmp_path / "data" / "careerdesk.db") as connection:
            remaining = connection.execute(
                "SELECT COUNT(*) FROM applications WHERE user_id = ?",
                (guest_user_id,),
            ).fetchone()[0]
    finally:
        get_settings.cache_clear()

    assert entered.json() == {"authenticated": True, "kind": "guest"}
    assert session.json() == {"authenticated": True, "kind": "guest"}
    assert created.status_code == 201
    assert logged_out.json() == {"authenticated": False, "cleanup": "purged"}
    assert after_logout.status_code == 401
    assert remaining == 0


def test_embedded_session_lifespan_owns_guest_cleanup_task(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    app = create_app()
    try:
        with TestClient(app, base_url="https://careerdesk.example.com"):
            cleanup_task = app.state.guest_cleanup_task
            assert cleanup_task.done() is False
        assert cleanup_task.done() is True
    finally:
        get_settings.cache_clear()
