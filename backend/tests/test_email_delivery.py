"""Mocked tests for Apps Script and Resend email transports."""
from email.message import EmailMessage

import httpx
import pytest

from services import email_delivery


APPS_SCRIPT_URL = "https://script.google.com/macros/s/test-deployment/exec"
TEST_SECRET = "test-shared-secret-that-is-at-least-32-chars-long"


@pytest.fixture
def resend_env(monkeypatch):
    monkeypatch.setenv("EMAIL_PROVIDER", "resend")
    monkeypatch.setenv("RESEND_API_KEY", "test-resend-key")
    monkeypatch.setenv("EMAIL_FROM", "onboarding@resend.dev")
    monkeypatch.delenv("GOOGLE_APPS_SCRIPT_URL", raising=False)
    monkeypatch.delenv("GOOGLE_APPS_SCRIPT_SECRET", raising=False)


@pytest.fixture
def apps_script_env(monkeypatch):
    monkeypatch.setenv("EMAIL_PROVIDER", "apps_script")
    monkeypatch.setenv("GOOGLE_APPS_SCRIPT_URL", APPS_SCRIPT_URL)
    monkeypatch.setenv("GOOGLE_APPS_SCRIPT_SECRET", TEST_SECRET)
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.delenv("EMAIL_FROM", raising=False)


def _message(recipient="verified@example.com"):
    message = EmailMessage()
    message["To"] = recipient
    message["Subject"] = "Reset your Voice2Store password"
    message.set_content("Your code is 012345. It expires in 5 minutes.")
    return message


def _mock_response(status_code, body=None, *, url=APPS_SCRIPT_URL, headers=None):
    return httpx.Response(status_code, json=body,
                          request=httpx.Request("POST", url), headers=headers)


def test_apps_script_sends_recovery_email(apps_script_env, monkeypatch, caplog):
    calls = []

    def mock_post(url, **kwargs):
        calls.append((url, kwargs))
        return _mock_response(200, {"ok": True})

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    email_delivery.send(_message())

    assert len(calls) == 1
    url, request = calls[0]
    assert url == APPS_SCRIPT_URL
    assert request["json"] == {
        "secret": TEST_SECRET,
        "to": "verified@example.com",
        "subject": "Reset your Voice2Store password",
        "text": "Your code is 012345. It expires in 5 minutes.\n",
        "html": "",
    }
    assert request["timeout"] == email_delivery.APPS_SCRIPT_TIMEOUT_SECONDS
    assert request["follow_redirects"] is False
    assert TEST_SECRET not in caplog.text
    assert "verified@example.com" not in caplog.text
    assert "012345" not in caplog.text


def test_apps_script_supports_plain_and_html_content(apps_script_env, monkeypatch):
    calls = []

    def mock_post(url, **kwargs):
        calls.append(kwargs["json"])
        return _mock_response(200, {"ok": True})

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    message = _message()
    message.add_alternative("<p>Your reset code is <strong>012345</strong>.</p>", subtype="html")
    email_delivery.send(message)

    assert calls[0]["text"].startswith("Your code is 012345")
    assert "<strong>012345</strong>" in calls[0]["html"]


def test_apps_script_follows_google_content_redirect(apps_script_env, monkeypatch):
    calls = []
    final_url = "https://script.googleusercontent.com/macros/echo?result=test"

    def mock_post(url, **kwargs):
        calls.append(("POST", url, kwargs))
        return _mock_response(302, url=url, headers={"Location": final_url})

    def mock_get(url, **kwargs):
        calls.append(("GET", url, kwargs))
        return httpx.Response(200, json={"ok": True},
                              request=httpx.Request("GET", url))

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    monkeypatch.setattr(email_delivery.httpx, "get", mock_get)
    email_delivery.send(_message())

    assert [call[0] for call in calls] == ["POST", "GET"]
    assert calls[1][1] == final_url


def test_apps_script_rejects_untrusted_redirect(apps_script_env, monkeypatch):
    calls = []

    def mock_post(url, **kwargs):
        calls.append(url)
        return _mock_response(302, url=url,
                             headers={"Location": "https://attacker.example/capture"})

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.error_code == "invalid_redirect"
    assert calls == [APPS_SCRIPT_URL]


def test_apps_script_rejects_invalid_shared_secret(apps_script_env, monkeypatch, caplog):
    monkeypatch.setattr(email_delivery.httpx, "post",
                        lambda *_args, **_kwargs: _mock_response(
                            200, {"ok": False, "error": "invalid_secret"}))

    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())

    assert error.value.provider == "apps_script"
    assert error.value.error_code == "invalid_secret"
    assert TEST_SECRET not in caplog.text
    assert "012345" not in caplog.text


def test_apps_script_rejects_invalid_recipient_before_request(apps_script_env, monkeypatch):
    def unexpected_request(*_args, **_kwargs):
        pytest.fail("Invalid recipient must not be sent to Apps Script")

    monkeypatch.setattr(email_delivery.httpx, "post", unexpected_request)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message("not-an-email"))
    assert error.value.error_code == "invalid_recipient"


def test_apps_script_reports_recipient_rejection(apps_script_env, monkeypatch):
    monkeypatch.setattr(email_delivery.httpx, "post",
                        lambda *_args, **_kwargs: _mock_response(
                            200, {"ok": False, "error": "invalid_recipient"}))
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.error_code == "invalid_recipient"


@pytest.mark.parametrize("missing", ["GOOGLE_APPS_SCRIPT_URL", "GOOGLE_APPS_SCRIPT_SECRET"])
def test_apps_script_missing_configuration_fails_without_fallback(apps_script_env, monkeypatch, missing):
    monkeypatch.delenv(missing)

    def unexpected_request(*_args, **_kwargs):
        pytest.fail("No provider request is allowed with missing Apps Script configuration")

    monkeypatch.setattr(email_delivery.httpx, "post", unexpected_request)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.provider == "apps_script"
    assert error.value.error_code == "missing_configuration"


def test_apps_script_timeout_is_sanitized(apps_script_env, monkeypatch, caplog):
    def timeout(*_args, **_kwargs):
        raise httpx.ReadTimeout("private recipient 012345 and shared secret")

    monkeypatch.setattr(email_delivery.httpx, "post", timeout)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())

    assert error.value.error_code == "timeout"
    assert TEST_SECRET not in caplog.text
    assert "verified@example.com" not in caplog.text
    assert "012345" not in caplog.text
    assert "private recipient" not in caplog.text


def test_apps_script_network_failure_is_sanitized(apps_script_env, monkeypatch, caplog):
    request = httpx.Request("POST", APPS_SCRIPT_URL)

    def network_failure(*_args, **_kwargs):
        raise httpx.ConnectError("private recipient and secret details", request=request)

    monkeypatch.setattr(email_delivery.httpx, "post", network_failure)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())

    assert error.value.error_code == "network_error"
    assert "ConnectError" in caplog.text
    assert "verified@example.com" not in caplog.text
    assert TEST_SECRET not in caplog.text
    assert "private recipient" not in caplog.text


def test_apps_script_http_error(apps_script_env, monkeypatch):
    monkeypatch.setattr(email_delivery.httpx, "post",
                        lambda *_args, **_kwargs: _mock_response(503, {"message": "private"}))
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.status_code == 503
    assert error.value.error_code == "http_error"


def test_apps_script_invalid_json_response(apps_script_env, monkeypatch):
    response = httpx.Response(200, text="not-json",
                              request=httpx.Request("POST", APPS_SCRIPT_URL))
    monkeypatch.setattr(email_delivery.httpx, "post", lambda *_args, **_kwargs: response)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.error_code == "invalid_response"


def test_apps_script_reports_gmail_daily_quota_exhaustion(apps_script_env, monkeypatch):
    monkeypatch.setattr(email_delivery.httpx, "post",
                        lambda *_args, **_kwargs: _mock_response(
                            200, {"ok": False, "error": "quota_exhausted"}))
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.error_code == "quota_exhausted"


def test_selected_provider_failure_does_not_fall_back(apps_script_env, monkeypatch):
    calls = []

    def mock_post(url, **kwargs):
        calls.append(url)
        return _mock_response(200, {"ok": False, "error": "internal_error"})

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    with pytest.raises(email_delivery.EmailDeliveryError):
        email_delivery.send(_message())
    assert calls == [APPS_SCRIPT_URL]


def test_send_posts_message_to_resend(resend_env, monkeypatch):
    calls = []

    def mock_post(url, **kwargs):
        calls.append((url, kwargs))
        return _mock_response(200, {"id": "email_test_id"}, url=url)

    monkeypatch.setattr(email_delivery.httpx, "post", mock_post)
    email_delivery.send(_message())

    assert len(calls) == 1
    url, request = calls[0]
    assert url == email_delivery.RESEND_EMAILS_URL
    assert request["headers"]["Authorization"] == "Bearer test-resend-key"
    assert request["json"] == {
        "from": "onboarding@resend.dev",
        "to": ["verified@example.com"],
        "subject": "Reset your Voice2Store password",
        "text": "Your code is 012345. It expires in 5 minutes.\n",
    }
    assert request["timeout"] == email_delivery.RESEND_TIMEOUT_SECONDS


@pytest.mark.parametrize(
    ("status_code", "body", "error_code"),
    [
        (401, {"name": "authentication_error", "message": "private detail"}, "authentication_error"),
        (422, {"name": "invalid_recipient", "message": "private detail"}, "invalid_recipient"),
        (429, {"name": "rate_limit_exceeded", "message": "private detail"}, "rate_limit_exceeded"),
    ],
)
def test_resend_http_rejection_is_reported(resend_env, monkeypatch, caplog,
                                           status_code, body, error_code):
    monkeypatch.setattr(email_delivery.httpx, "post",
                        lambda url, **kwargs: _mock_response(status_code, body, url=url))

    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message("private-recipient@example.com"))

    assert error.value.status_code == status_code
    assert error.value.error_code == error_code
    assert str(status_code) in caplog.text
    assert "private-recipient@example.com" not in caplog.text
    assert "private detail" not in caplog.text
    assert "test-resend-key" not in caplog.text


def test_resend_timeout_is_reported(resend_env, monkeypatch, caplog):
    def timeout(*_args, **_kwargs):
        raise httpx.ReadTimeout("private recipient and token details")

    monkeypatch.setattr(email_delivery.httpx, "post", timeout)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.error_code == "timeout"
    assert "private recipient" not in caplog.text


def test_missing_resend_configuration_fails_without_fallback(monkeypatch):
    monkeypatch.setenv("EMAIL_PROVIDER", "resend")
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.delenv("EMAIL_FROM", raising=False)

    def unexpected_request(*_args, **_kwargs):
        pytest.fail("Resend must not be called without configuration")

    monkeypatch.setattr(email_delivery.httpx, "post", unexpected_request)
    with pytest.raises(email_delivery.EmailDeliveryError) as error:
        email_delivery.send(_message())
    assert error.value.provider == "resend"
    assert error.value.error_code == "missing_configuration"
