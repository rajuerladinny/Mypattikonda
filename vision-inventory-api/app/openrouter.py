"""Async OpenRouter client that turns an image into a list of detected objects."""

import asyncio
import base64
import json
import logging
import re
from typing import Any

import httpx
from pydantic import ValidationError

from .config import Settings
from .errors import VisionError
from .schemas import DetectedObject

log = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are the vision step of a home/property inventory system.
Identify every distinct physical, movable or inventory-worthy object visible in the image
(furniture, appliances, electronics, decor, tools, containers, etc.).

Rules:
- Use a short, lowercase, singular common noun for "name" (e.g. "chair", "table", "lamp").
- Group identical items: one entry per kind of object, with "quantity" set to the visible count.
- "confidence" is your confidence from 0 to 1 that the object is present.
- "category" is a broad inventory category (e.g. "furniture", "electronics", "appliance", "decor").
- Do not list people, animals, walls, floors, ceilings, windows or doors.
- If no objects are visible, return an empty list.
Respond with JSON only, in exactly this shape:
{"objects": [{"name": "chair", "quantity": 2, "confidence": 0.9, "category": "furniture"}]}"""

USER_PROMPT = "List the objects in this image for the inventory."

RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "inventory_objects",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "objects": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "quantity": {"type": "integer"},
                            "confidence": {"type": "number"},
                            "category": {"type": "string"},
                        },
                        "required": ["name", "quantity", "confidence", "category"],
                        "additionalProperties": False,
                    },
                }
            },
            "required": ["objects"],
            "additionalProperties": False,
        },
    },
}

_RETRYABLE = {408, 409, 425, 429, 500, 502, 503, 504}


class OpenRouterClient:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self._sem = asyncio.Semaphore(settings.max_concurrency)
        self._http = httpx.AsyncClient(
            base_url=settings.openrouter_base_url,
            timeout=httpx.Timeout(settings.request_timeout_s, connect=10.0),
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    async def detect_objects(self, image: bytes, mime: str) -> list[DetectedObject]:
        if not self.settings.openrouter_api_key:
            raise VisionError(503, "OPENROUTER_API_KEY is not set on the server.")

        data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
        payload: dict[str, Any] = {
            "model": self.settings.openrouter_model,
            "temperature": 0,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": USER_PROMPT},
                        {"type": "image_url", "image_url": {"url": data_url}},
                    ],
                },
            ],
        }
        if self.settings.structured_output:
            payload["response_format"] = RESPONSE_FORMAT

        async with self._sem:
            body = await self._post_with_retries(payload)

        content = _message_text(body)
        return normalize(parse_objects(content))

    async def _post_with_retries(self, payload: dict[str, Any]) -> dict[str, Any]:
        headers = {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "HTTP-Referer": self.settings.openrouter_site_url,
            "X-Title": self.settings.openrouter_app_name,
        }
        attempt = 0
        while True:
            try:
                resp = await self._http.post("/chat/completions", json=payload, headers=headers)
            except httpx.TimeoutException as exc:
                if attempt < self.settings.max_retries:
                    attempt += 1
                    await asyncio.sleep(_backoff(attempt))
                    continue
                raise VisionError(504, "The vision model timed out.") from exc
            except httpx.HTTPError as exc:
                if attempt < self.settings.max_retries:
                    attempt += 1
                    await asyncio.sleep(_backoff(attempt))
                    continue
                raise VisionError(502, f"Could not reach OpenRouter: {exc}") from exc

            if resp.status_code == 200:
                body = resp.json()
                # OpenRouter can return 200 with an error object (e.g. provider failure).
                if "error" in body and not body.get("choices"):
                    raise VisionError(502, f"OpenRouter error: {_error_message(body)}")
                return body

            # Model doesn't support structured output: retry once with prompt-only JSON.
            if resp.status_code == 400 and "response_format" in payload:
                log.info("Model rejected response_format; retrying without it: %s", resp.text[:300])
                payload = {k: v for k, v in payload.items() if k != "response_format"}
                continue

            if resp.status_code in _RETRYABLE and attempt < self.settings.max_retries:
                attempt += 1
                await asyncio.sleep(_retry_after(resp) or _backoff(attempt))
                continue

            raise _map_error(resp)


def _backoff(attempt: int) -> float:
    return min(0.5 * 2 ** (attempt - 1), 8.0)


def _retry_after(resp: httpx.Response) -> float | None:
    try:
        return min(float(resp.headers.get("retry-after", "")), 10.0)
    except ValueError:
        return None


def _error_message(body: Any) -> str:
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict):
            return str(err.get("message") or err)
        if err:
            return str(err)
    return "unknown error"


def _map_error(resp: httpx.Response) -> VisionError:
    try:
        msg = _error_message(resp.json())
    except ValueError:
        msg = resp.text[:300] or resp.reason_phrase
    code = resp.status_code
    if code in (401, 403):
        return VisionError(502, f"OpenRouter rejected the API key ({code}): {msg}")
    if code == 402:
        return VisionError(502, f"OpenRouter account has insufficient credits: {msg}")
    if code == 429:
        return VisionError(429, f"Rate limited by OpenRouter: {msg}")
    if code == 400:
        return VisionError(502, f"OpenRouter rejected the request (check OPENROUTER_MODEL supports images): {msg}")
    return VisionError(502, f"OpenRouter returned {code}: {msg}")


def _message_text(body: dict[str, Any]) -> str:
    try:
        content = body["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise VisionError(502, "OpenRouter response had no message content.") from exc
    if isinstance(content, list):  # some providers return content parts
        content = "".join(p.get("text", "") for p in content if isinstance(p, dict))
    if not content:
        raise VisionError(502, "The vision model returned an empty response.")
    return content


_FENCE = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL)


def parse_objects(text: str) -> list[DetectedObject]:
    """Parse the model's JSON, tolerating code fences and surrounding prose."""
    candidates = [text.strip()]
    candidates += [m.strip() for m in _FENCE.findall(text)]
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        candidates.append(text[start : end + 1])

    for cand in candidates:
        try:
            data = json.loads(cand)
        except json.JSONDecodeError:
            continue
        items = data.get("objects") if isinstance(data, dict) else data
        if not isinstance(items, list):
            continue
        objects = []
        for item in items:
            if isinstance(item, str):
                item = {"name": item}
            if not isinstance(item, dict):
                continue
            if isinstance(item.get("confidence"), (int, float)):
                item["confidence"] = max(0.0, min(1.0, float(item["confidence"])))
            if not isinstance(item.get("quantity"), int) or item["quantity"] < 1:
                item["quantity"] = 1
            try:
                objects.append(DetectedObject.model_validate(item))
            except ValidationError:
                continue
        return objects

    raise VisionError(502, "The vision model did not return valid JSON.")


def normalize(objects: list[DetectedObject]) -> list[DetectedObject]:
    """Lowercase/trim names and merge duplicates (summing quantities)."""
    merged: dict[str, DetectedObject] = {}
    for obj in objects:
        name = " ".join(obj.name.lower().split())
        if not name:
            continue
        if name in merged:
            prev = merged[name]
            prev.quantity += obj.quantity
            if obj.confidence is not None:
                prev.confidence = max(prev.confidence or 0.0, obj.confidence)
            prev.category = prev.category or obj.category
        else:
            merged[name] = obj.model_copy(update={"name": name})
    return sorted(merged.values(), key=lambda o: (-(o.confidence or 0), o.name))
