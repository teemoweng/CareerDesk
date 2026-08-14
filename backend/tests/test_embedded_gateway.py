import pytest
from pydantic import ValidationError

from careerdesk.core.config import Settings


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


def test_server_embedded_gateway_disables_the_local_fake_user_default():
    settings = Settings(
        _env_file=None,
        runtime_mode="server",
        embedded_gateway_username="teemo",
        embedded_gateway_password="a-strong-deployment-password",
    )

    assert settings.dev_fake_user is None
