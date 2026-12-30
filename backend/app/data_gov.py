"""Asking data.gov.in for records. The one place that sends our key.

The key travels in the web address, and httpx puts the full address in its error messages. Errors raised
here never carry the address, so the key can't reach a log or an editor's screen."""

from __future__ import annotations

import httpx

from .config import get_settings


class DataGovError(RuntimeError):
    """A failed request, described without its address."""


def records(resource: str, client: httpx.Client | None = None, timeout: float = 20, *, metadata: dict | None = None, **params: str) -> list[dict]:
    key = get_settings().data_gov_api_key
    if not key:
        raise DataGovError("DATA_GOV_API_KEY is not set.")
    own = client is None
    client = client or httpx.Client(timeout=timeout, headers={"User-Agent": "ManaOoru/1.0"})
    problem = None
    try:
        r = client.get(f"https://api.data.gov.in/resource/{resource}",
                       params={"api-key": key.strip(), "format": "json", **params})
        if r.status_code != 200:
            problem = f"data.gov.in answered {r.status_code}"
        else:
            data = r.json()
            found = data.get("records") if isinstance(data, dict) else None
            if isinstance(found, list) and all(isinstance(row, dict) for row in found):
                if metadata is not None and str(data.get("total", "")).isdigit():
                    metadata["total"] = int(data["total"])
                return found
            problem = "data.gov.in sent no list of records"
    except httpx.HTTPError as exc:
        problem = f"data.gov.in could not be reached ({type(exc).__name__})"
    except ValueError:
        problem = "data.gov.in sent something that isn't JSON"
    finally:
        if own:
            client.close()
    raise DataGovError(problem)  # outside the except block: the original error (with the address) isn't chained
