"""AI provider abstraction.

Every AI capability is one method on a provider. `LiveProvider` calls an LLM directly
and must return JSON; `MockProvider` is a deterministic, rule-based stand-in so the
whole product can be demonstrated with zero AI cost. `run_ai()` picks the provider from AI_MODE and
falls back to mock (clearly flagged) if the live call fails. Swapping providers = adding one class.
"""

import json
import logging
import os
import re
from typing import Any
import asyncio
import httpx
from services import mock_ai

logger = logging.getLogger(__name__)
CATEGORIES = "grocery, electronics, clothing, bakery, stationery, hardware, gift, mobile_accessories, medical, general"

NO_FABRICATION = (
    "Never invent phone numbers, addresses, prices, opening hours, years in business, awards, ratings, "
    "reviews or testimonials. Unknown values stay null. Keep shop and product names exactly as the user said "
    "them (do not translate names). Output plain text values only: no HTML, no markdown, no scripts."
)


class AIError(Exception):
    pass


def _parse_json(raw: str) -> dict:
    s = raw.strip()
    s = re.sub(r"^```(?:json)?\s*|\s*```$", "", s)
    start, end = s.find("{"), s.rfind("}")
    if start == -1 or end == -1:
        raise AIError("Model did not return JSON")
    data = json.loads(s[start : end + 1])
    if not isinstance(data, dict):
        raise AIError("Model JSON was not an object")
    return data


# ---- provider selection: AI_PROVIDER = openai | gemini | anthropic ----
PROVIDER_KEYS = {"openai": "OPENAI_API_KEY",
                 "gemini": "GEMINI_API_KEY", "anthropic": "ANTHROPIC_API_KEY"}
DEFAULT_MODELS = {"openai": "gpt-4o-mini", "gemini": "gemini-2.0-flash", "anthropic": "claude-sonnet-4-5"}
HTTP_TIMEOUT = 60.0


def ai_provider_name() -> str:
    name = os.environ.get("AI_PROVIDER", "openai").strip().lower() or "openai"
    if name not in PROVIDER_KEYS:
        raise AIError(f"Unknown AI_PROVIDER '{name}'. Use openai, gemini or anthropic")
    return name


def _key_for(provider: str) -> str:
    key = os.environ.get(PROVIDER_KEYS[provider], "").strip()
    if not key:
        raise AIError(f"{PROVIDER_KEYS[provider]} is not configured")
    return key


def _model_for(provider: str) -> str:
    return os.environ.get("AI_MODEL", "").strip() or DEFAULT_MODELS[provider]


async def _http_raw(provider: str, system: str, prompt: str) -> str:
    """Direct REST calls with request timing."""
    import httpx
    import time
    import logging

    logger = logging.getLogger(__name__)
    total_started = time.perf_counter()

    key, model = _key_for(provider), _model_for(provider)

    if provider == "openai":
        url = "https://api.openai.com/v1/chat/completions"
        headers = {"Authorization": f"Bearer {key}"}
        body = {
            "model": model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt}
            ]
        }
    elif provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": key,
            "anthropic-version": "2023-06-01"
        }
        body = {
            "model": model,
            "max_tokens": 2048,
            "system": system,
            "messages": [{"role": "user", "content": prompt}]
        }
    else:
        url = (
            f"https://generativelanguage.googleapis.com/"
            f"v1beta/models/{model}:generateContent"
        )
        headers = {"x-goog-api-key": key}
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"}
        }

    request_started = time.perf_counter()

    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
            resp = await client.post(url, headers=headers, json=body)

        request_time = time.perf_counter() - request_started

        logger.info(
            "AI API request completed | provider=%s | status=%s | time=%.2fs",
            provider, resp.status_code, request_time
        )

        if resp.status_code >= 400:
            raise AIError(
                f"{provider} returned HTTP {resp.status_code}: {resp.text[:200]}"
            )

        data = resp.json()

        if provider == "openai":
            result = data["choices"][0]["message"]["content"]
        elif provider == "anthropic":
            result = "".join(
                b.get("text", "")
                for b in data["content"]
                if b.get("type") == "text"
            )
        else:
            result = data["candidates"][0]["content"]["parts"][0]["text"]

        return result

    except (KeyError, IndexError, TypeError) as e:
        raise AIError(f"Unexpected {provider} response shape: {e}")

    finally:
        logger.info(
            "AI API total function time | provider=%s | time=%.2fs",
            provider, time.perf_counter() - total_started
        )



async def _llm_json(system: str, prompt: str) -> dict:
    provider = ai_provider_name()
    last_err: Exception | None = None

    for attempt in range(2):
        try:
            raw = await _http_raw(provider, system, prompt)

        except (AIError, httpx.TimeoutException, httpx.TransportError) as e:
            last_err = e

            retryable = (
                isinstance(e, (httpx.TimeoutException, httpx.TransportError))
                or (
                    isinstance(e, AIError)
                    and any(
                        f"HTTP {status}" in str(e)
                        for status in (429, 502, 503, 504)
                    )
                )
            )

            if retryable and attempt == 0:
                logger.warning(
                    "Temporary AI error: %s. Retrying once in 1.5 seconds.",
                    e
                )
                await asyncio.sleep(1.5)
                continue

            raise

        try:
            return _parse_json(raw)

        except (json.JSONDecodeError, AIError) as e:
            last_err = e

    raise AIError(f"Invalid JSON from model: {last_err}")




class LiveProvider:
    name = "live"

    async def interview_turn(self, collected: dict, missing: list[str], current_field: str | None,
                             history: list[dict], text: str) -> dict:
        system = (
            "You are the friendly Voice2Store interviewer helping an Indian small shop owner build a website. "
            "They speak English, Hindi or Hinglish. Extract business facts from their NEW message only. "
            + NO_FABRICATION
            + " Return ONLY a JSON object with keys: "
            '"extracted": {"name","category","description","phone","whatsapp","email","address","city",'
            '"hours_open" (HH:MM 24h),"hours_close" (HH:MM 24h),"holidays" (list of english weekday names),'
            '"products" (list of {"name","price" (number or null),"unit","category","description"}),"language" ("en"|"hi"|"hinglish"),'
            '"theme_preference","whatsapp_same_as_phone" (true/false/null),"no_holidays" (true/false/null)} '
            "- include only keys the user actually stated; "
            f'"category_confident": boolean (category must be one of: {CATEGORIES}; if unsure, omit category and set false); '
            '"reply": one short warm acknowledgement plus exactly ONE question about the first item of still_missing '
            "that this message did not answer. If the user's answer to last_question was a short reply (e.g. just a name "
            "or 'haan'), interpret it as the answer to that question. Reply in the user's style: English, Hindi "
            "(Devanagari) or Hinglish (Latin script). Do not ask about things already known."
        )
        prompt = json.dumps({
            "known_info": collected,
            "still_missing": missing,
            "last_question": current_field,
            "recent_conversation": history[-6:],
            "new_message": text,
        }, ensure_ascii=False, default=str)
        return await _llm_json(system, prompt)

    async def generate_content(self, info: dict, template: str) -> dict:
        system = (
            "You write concise storefront copy for Indian small shops. " + NO_FABRICATION +
            " Write in the shop's preferred language (en = English, hi = simple Hindi in Devanagari, hinglish = "
            "Hinglish in Latin script). Return ONLY JSON with keys: hero_heading (max 60 chars), tagline (max 120), "
            "description (one sentence, max 200), about (2-3 sentences, max 500, only facts given + generic warm tone), "
            "contact_text (max 200), cta_label (max 25), seo_title (max 60, name + city if known), seo_description "
            "(max 155), primary_color (hex), accent_color (hex), product_descriptions (object: exact product name -> "
            "short description max 100 chars, no prices, no claims)."
        )
        return await _llm_json(system, json.dumps({"shop": info, "template": template}, ensure_ascii=False, default=str))

    async def regenerate(self, section: str, website: dict, products: list[dict]) -> dict:
        keys = mock_ai.REGEN_KEYS[section]
        system = (
            "You improve one section of a small-shop website. " + NO_FABRICATION +
            f" Return ONLY JSON with exactly these keys: {', '.join(keys)}. Make it noticeably different from the "
            "current text, natural and concise, in the shop's language. Colors must be 6-digit hex and readable."
            + (" product_descriptions maps each exact product name to a description (max 100 chars)." if section == "products" else "")
        )
        ctx = {"business": website["business"], "hours": website["hours"], "content": website["content"],
               "theme": website["theme"], "seo": website["seo"], "products": [p["name"] for p in products]}
        return await _llm_json(system, json.dumps({"section": section, "website": ctx}, ensure_ascii=False, default=str))


    async def assistant(self, command: str, website: dict) -> dict:
        system = (
            "You are a website improvement assistant. You can ONLY change these fields (dotted paths): "
            + ", ".join(mock_ai.ASSISTANT_PATHS)
            + " , plus 'sections.<hero|about|offers|products|hours|location|contact>.visible' (boolean). "
            "template must be one of electronics, grocery, clothing, bakery. Colors are 6-digit hex. "
            + NO_FABRICATION +
            ' Return ONLY JSON: {"changes": {"<path>": <value>}, "message": "one sentence telling the owner what you changed"}. '
            "If the request is impossible with these fields, return empty changes and explain briefly."
        )

        ctx = {
            k: website[k]
            for k in ("template", "business", "content", "theme", "seo", "sections")
        }

        user_prompt = json.dumps(
            {"command": command, "website": ctx},
            ensure_ascii=False,
            default=str
        )

        logger.info(
            "Website assistant prompt size | chars=%d",
            len(user_prompt)
        )

        return await _llm_json(system, user_prompt)

LIVE = LiveProvider()
MOCK = mock_ai.MockProvider()


async def run_ai(method: str, *args: Any) -> tuple[dict, str, str | None]:
    """Returns (result, mode, notice). mode is 'live' or 'mock'; notice explains a fallback."""
    if os.environ.get("AI_MODE", "live").lower() == "mock":
        return await getattr(MOCK, method)(*args), "mock", "Demo mode: responses come from a rule-based mock, not a real AI model."
    if ai_mode() == "mock":  # live requested but the selected provider has no key (or AI_PROVIDER is invalid)
        return await getattr(MOCK, method)(*args), "mock", "Demo mode: no AI key is configured, so a rule-based mock answered instead of a real AI model."
    try:
        return await getattr(LIVE, method)(*args), "live", None
    except Exception as e:  # budget, network, bad JSON, missing key
        logger.warning(
    "Live AI failed for %s, falling back to mock: %r (Exception: %s)",
    method, e, type(e).__name__
)
        result = await getattr(MOCK, method)(*args)
        return result, "mock", "The AI service was unavailable, so a rule-based demo mode answered instead."


def ai_mode() -> str:
    """'live' only when AI_MODE allows it AND the selected provider has a key; otherwise the labelled mock."""
    if os.environ.get("AI_MODE", "live").lower() == "mock":
        return "mock"
    try:
        _key_for(ai_provider_name())
        return "live"
    except AIError:
        return "mock"
