import base64

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from pydantic import ValidationError

from careerdesk.core.config import Settings, get_settings
from careerdesk.platform.http.embedded_gateway import EmbeddedBasicAuthGatewayMiddleware


def _basic(username: str, password: str) -> dict[str, str]:
    token = base64.b64encode(f"{username}:{password}".encode()).decode()
    return {"Authorization": f"Basic {token}"}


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


def test_embedded_gateway_protects_the_site_but_leaves_health_public(monkeypatch, tmp_path):
    _server_env(monkeypatch, tmp_path)
    from careerdesk.bootstrap.app import create_app

    try:
        with TestClient(create_app(), base_url="https://careerdesk.example.com") as client:
            health = client.get("/healthz")
            anonymous = client.get("/")
            forged = client.get(
                "/",
                headers={"Remote-User": "attacker", "X-Gateway-Auth": "internal-gateway-secret"},
            )
            authenticated = client.get(
                "/",
                headers=_basic("teemo", "a-strong-deployment-password"),
            )
    finally:
        get_settings.cache_clear()

    assert health.status_code == 200
    assert anonymous.status_code == forged.status_code == 401
    assert anonymous.headers["www-authenticate"] == 'Basic realm="CareerDesk", charset="UTF-8"'
    assert authenticated.status_code == 200


@pytest.mark.parametrize(
    ("username", "password"),
    [
        ("teemo", None),
        (None, "a-strong-deployment-password"),
        ("teemo", "too-short"),
        ("bad:name", "a-strong-deployment-password"),
    ],
)
def test_embedded_gateway_credentials_are_complete_and_safe(username, password):
    with pytest.raises(ValidationError, match="embedded gateway"):
        Settings(
            _env_file=None,
            embedded_gateway_username=username,
            embedded_gateway_password=password,
        )


def test_authenticated_browser_cannot_override_trusted_identity_headers():
    app = FastAPI()

    @app.get("/")
    async def identity(request: Request):
        return {
            "remote_user": request.headers.getlist("remote-user"),
            "gateway_secret": request.headers.getlist("x-gateway-auth"),
        }

    app.add_middleware(
        EmbeddedBasicAuthGatewayMiddleware,
        username="teemo",
        password="a-strong-deployment-password",
        gateway_secret="trusted-secret",
    )
    client = TestClient(app)

    response = client.get(
        "/",
        headers={
            **_basic("teemo", "a-strong-deployment-password"),
            "Remote-User": "attacker",
            "X-Gateway-Auth": "forged-secret",
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "remote_user": ["teemo"],
        "gateway_secret": ["trusted-secret"],
    }


def test_server_embedded_gateway_disables_the_local_fake_user_default():
    settings = Settings(
        _env_file=None,
        runtime_mode="server",
        embedded_gateway_username="teemo",
        embedded_gateway_password="a-strong-deployment-password",
    )

    assert settings.dev_fake_user is None
