"""Shared SMTP transport for account recovery and order lifecycle messages."""
import os
import smtplib
import ssl
from email.message import EmailMessage


def configured() -> bool:
    return all(os.getenv(key) for key in ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM"))


def send(message: EmailMessage) -> None:
    if not configured():
        raise RuntimeError("Email delivery is not configured")
    message["From"] = os.environ["SMTP_FROM"]
    port = int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    host = os.environ["SMTP_HOST"]
    connection = (smtplib.SMTP_SSL(host, port, timeout=12, context=context)
                  if port == 465 else smtplib.SMTP(host, port, timeout=12))
    with connection as smtp:
        if port != 465:
            smtp.starttls(context=context)
        smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)
