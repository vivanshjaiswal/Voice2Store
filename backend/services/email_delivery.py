"""Provider-selected email transport for recovery and customer notifications."""
import json
import logging
import os
import re
from email.message import EmailMessage
from email.utils import getaddresses
from urllib.parse import urljoin, urlparse

import httpx

logger = logging.getLogger(__name__)
RESEND_EMAILS_URL = "https://api.resend.com/emails"
APPS_SCRIPT_TIMEOUT_SECONDS = 12.0
RESEND_TIMEOUT_SECONDS = 12.0
MAX_SUBJECT_LENGTH = 200
MAX_MESSAGE_LENGTH = 12_000
MAX_REQUEST_LENGTH = 25_000
MAX_APPS_SCRIPT_REDIRECTS = 3
APPS_SCRIPT_HOST = "script.google.com"
APPS_SCRIPT_REDIRECT_HOST = "script.googleusercontent.com"
_SAFE_ERROR_CODE = re.compile(r"[^A-Za-z0-9_.-]")
_KNOWN_APPS_SCRIPT_ERRORS = {
    "invalid_secret", "invalid_recipient", "invalid_subject", "invalid_message",
    "malformed_request", "request_too_large", "quota_exhausted", "internal_error",
}
_EMAIL_ADDRESS = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)


class EmailDeliveryError(RuntimeError):
    """A sanitized email delivery failure suitable for caller-side handling."""

    def __init__(self, message: str, *, provider: str | None = None,
                 status_code: int | None = None, error_code: str | None = None):
        super().__init__(message)
        self.provider = provider
        self.status_code = status_code
        self.error_code = error_code


def _provider_name(provider: str | None = None) -> str:
    selected = provider or os.getenv("EMAIL_PROVIDER", "apps_script")
    selected = selected.strip().lower()
    if selected not in {"apps_script", "resend"}:
        raise EmailDeliveryError("Email provider is not supported", error_code="invalid_provider")
    return selected


def _apps_script_url_valid(url: str) -> bool:
    try:
        parsed = urlparse(url)
        return (parsed.scheme == "https" and parsed.hostname == APPS_SCRIPT_HOST and
                parsed.username is None and parsed.password is None and
                parsed.path.startswith("/macros/s/") and parsed.path.endswith("/exec"))
    except ValueError:
        return False


def configured(provider: str | None = None) -> bool:
    try:
        selected = _provider_name(provider)
    except EmailDeliveryError:
        return False

    if selected == "resend":
        return bool(os.getenv("RESEND_API_KEY", "").strip() and
                    os.getenv("EMAIL_FROM", "").strip())
    url = os.getenv("GOOGLE_APPS_SCRIPT_URL", "").strip()
    secret = os.getenv("GOOGLE_APPS_SCRIPT_SECRET", "").strip()
    return bool(len(secret) >= 32 and _apps_script_url_valid(url))


def _recipients(message: EmailMessage) -> list[str]:
    addresses = [address for _, address in getaddresses(message.get_all("To", [])) if address]
    if not addresses:
        raise EmailDeliveryError("Email recipient is invalid", error_code="invalid_recipient")
    return addresses


def _message_bodies(message: EmailMessage) -> tuple[str, str]:
    plain_part = message.get_body(preferencelist=("plain",))
    html_part = message.get_body(preferencelist=("html",))
    plain = plain_part.get_content() if plain_part is not None else ""
    html = html_part.get_content() if html_part is not None else ""
    return plain, html


def _validate_apps_script_message(message: EmailMessage) -> tuple[str, str, str, str]:
    recipients = _recipients(message)
    recipient = recipients[0] if len(recipients) == 1 else ""
    local_part = recipient.partition("@")[0]
    if (not recipient or len(recipient) > 254 or not _EMAIL_ADDRESS.fullmatch(recipient) or
            local_part.startswith(".") or local_part.endswith(".") or ".." in local_part):
        raise EmailDeliveryError("Email recipient is invalid", provider="apps_script",
                                 error_code="invalid_recipient")

    subject = str(message.get("Subject", ""))
    if (not subject or len(subject) > MAX_SUBJECT_LENGTH or
            any(ord(char) < 32 or ord(char) == 127 for char in subject)):
        raise EmailDeliveryError("Email subject is invalid", provider="apps_script",
                                 error_code="invalid_subject")

    plain, html = _message_bodies(message)
    if ((not plain and not html) or len(plain) > MAX_MESSAGE_LENGTH or
            len(html) > MAX_MESSAGE_LENGTH):
        raise EmailDeliveryError("Email message is invalid", provider="apps_script",
                                 error_code="invalid_message")
    return recipients[0], subject, plain, html


def _redirect_target(response: httpx.Response) -> str:
    location = response.headers.get("location")
    if not location:
        raise EmailDeliveryError("Apps Script redirect is invalid", provider="apps_script",
                                 status_code=response.status_code, error_code="invalid_redirect")
    target = urljoin(str(response.url), location)
    parsed = urlparse(target)
    if (parsed.scheme != "https" or parsed.hostname != APPS_SCRIPT_REDIRECT_HOST or
            parsed.username is not None or parsed.password is not None):
        raise EmailDeliveryError("Apps Script redirect is not allowed", provider="apps_script",
                                 status_code=response.status_code, error_code="invalid_redirect")
    return target


def _request_apps_script(url: str, payload: dict) -> httpx.Response:
    response = httpx.post(url, json=payload, timeout=APPS_SCRIPT_TIMEOUT_SECONDS,
                          follow_redirects=False)
    for _ in range(MAX_APPS_SCRIPT_REDIRECTS):
        if response.status_code not in {301, 302, 303, 307, 308}:
            return response
        target = _redirect_target(response)
        if response.status_code in {301, 302, 303}:
            response = httpx.get(target, timeout=APPS_SCRIPT_TIMEOUT_SECONDS,
                                 follow_redirects=False)
        else:
            response = httpx.post(target, json=payload, timeout=APPS_SCRIPT_TIMEOUT_SECONDS,
                                  follow_redirects=False)
    if response.status_code in {301, 302, 303, 307, 308}:
        raise EmailDeliveryError("Apps Script redirect limit exceeded", provider="apps_script",
                                 status_code=response.status_code, error_code="redirect_limit")
    return response


def _send_apps_script(message: EmailMessage) -> None:
    url = os.getenv("GOOGLE_APPS_SCRIPT_URL", "").strip()
    secret = os.getenv("GOOGLE_APPS_SCRIPT_SECRET", "").strip()
    missing = [name for name, value in (("GOOGLE_APPS_SCRIPT_URL", url),
                                         ("GOOGLE_APPS_SCRIPT_SECRET", secret)) if not value]
    if missing:
        logger.error("Apps Script email delivery is not configured (missing %s)", ", ".join(missing))
        raise EmailDeliveryError("Apps Script email delivery is not configured",
                                 provider="apps_script", error_code="missing_configuration")
    if len(secret) < 32:
        logger.error("Apps Script email delivery secret is too short")
        raise EmailDeliveryError("Apps Script email delivery secret is invalid",
                                 provider="apps_script", error_code="invalid_configuration")
    if not _apps_script_url_valid(url):
        logger.error("Apps Script email delivery URL is invalid")
        raise EmailDeliveryError("Apps Script email delivery URL is invalid",
                                 provider="apps_script", error_code="invalid_configuration")

    recipient, subject, plain, html = _validate_apps_script_message(message)
    payload = {"secret": secret, "to": recipient, "subject": subject,
               "text": plain, "html": html}
    if len(json.dumps(payload, ensure_ascii=False)) > MAX_REQUEST_LENGTH:
        raise EmailDeliveryError("Email request is too large", provider="apps_script",
                                 error_code="request_too_large")

    try:
        response = _request_apps_script(url, payload)
    except httpx.TimeoutException:
        logger.error("Apps Script email request timed out")
        raise EmailDeliveryError("Apps Script email request timed out", provider="apps_script",
                                 error_code="timeout") from None
    except httpx.RequestError as exc:
        logger.error("Apps Script email request failed (%s)", type(exc).__name__)
        raise EmailDeliveryError("Apps Script email request failed", provider="apps_script",
                                 error_code="network_error") from None

    if not response.is_success:
        logger.error("Apps Script email request failed (status=%s)", response.status_code)
        raise EmailDeliveryError("Apps Script email request failed", provider="apps_script",
                                 status_code=response.status_code, error_code="http_error")
    try:
        result = response.json()
    except ValueError:
        logger.error("Apps Script returned an invalid JSON response")
        raise EmailDeliveryError("Apps Script returned an invalid response", provider="apps_script",
                                 status_code=response.status_code, error_code="invalid_response") from None
    if not isinstance(result, dict) or result.get("ok") is not True:
        error = result.get("error") if isinstance(result, dict) else None
        code = (error if isinstance(error, str) and error in _KNOWN_APPS_SCRIPT_ERRORS
                else "invalid_response")
        logger.error("Apps Script rejected email request (error=%s)", code)
        raise EmailDeliveryError("Apps Script rejected the email request", provider="apps_script",
                                 status_code=response.status_code, error_code=code)


def _resend_error_code(response: httpx.Response) -> str | None:
    try:
        body = response.json()
    except ValueError:
        return None
    if not isinstance(body, dict):
        return None
    value = body.get("name") or body.get("code")
    if not isinstance(value, str):
        return None
    safe = _SAFE_ERROR_CODE.sub("", value)[:80]
    return safe or None


def _send_resend(message: EmailMessage) -> None:
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("EMAIL_FROM", "").strip()
    missing = [name for name, value in (("RESEND_API_KEY", api_key), ("EMAIL_FROM", sender)) if not value]
    if missing:
        logger.error("Resend email delivery is not configured (missing %s)", ", ".join(missing))
        raise EmailDeliveryError("Resend email delivery is not configured", provider="resend",
                                 error_code="missing_configuration")

    text_part = message.get_body(preferencelist=("plain",))
    body_text = text_part.get_content() if text_part is not None else message.get_content()
    payload = {"from": sender, "to": _recipients(message),
               "subject": str(message.get("Subject", "")), "text": body_text}
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    try:
        response = httpx.post(RESEND_EMAILS_URL, headers=headers, json=payload,
                              timeout=RESEND_TIMEOUT_SECONDS)
    except httpx.TimeoutException:
        logger.error("Resend email request timed out")
        raise EmailDeliveryError("Resend email request timed out", provider="resend",
                                 error_code="timeout") from None
    except httpx.RequestError as exc:
        logger.error("Resend email request failed (%s)", type(exc).__name__)
        raise EmailDeliveryError("Resend email request failed", provider="resend",
                                 error_code="network_error") from None
    if not response.is_success:
        code = _resend_error_code(response)
        logger.error("Resend rejected email request (status=%s)", response.status_code)
        raise EmailDeliveryError("Resend rejected the email request", provider="resend",
                                 status_code=response.status_code, error_code=code)


def send(message: EmailMessage, provider: str | None = None) -> None:
    """Send one email using the selected provider, with no provider fallback."""
    selected = _provider_name(provider)
    if selected == "apps_script":
        _send_apps_script(message)
    else:
        _send_resend(message)
