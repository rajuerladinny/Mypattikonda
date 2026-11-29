# Vision Inventory API

A FastAPI service that turns a photo into a structured inventory. Upload a JPEG or PNG and a
vision model on [OpenRouter](https://openrouter.ai) returns the objects it sees:

```json
{
  "objects": [
    { "name": "table", "quantity": 1, "confidence": 0.97, "category": "furniture" },
    { "name": "chair", "quantity": 4, "confidence": 0.95, "category": "furniture" }
  ],
  "model": "openai/gpt-4o-mini",
  "image": { "format": "jpeg", "width": 1568, "height": 1045, "sha256": "2a43…" },
  "processing_ms": 2310,
  "cached": false
}
```

| Endpoint | What it does |
|---|---|
| `POST /analyze` | Upload one image (multipart field `file`) and get the object list. |
| `WS /ws/analyze` | Real-time stream: send image frames, receive results plus what changed. |
| `GET /live` | Browser demo that streams your webcam (or an uploaded photo) to the WebSocket. |
| `GET /docs` | Swagger UI. `GET /openapi.json` is the OpenAPI schema. |
| `GET /health` | Shows the configured model and whether an API key is set. |

## Setup

Requires Python 3.10 or newer.

```bash
cd vision-inventory-api
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env                 # Windows: copy .env.example .env
# edit .env: set OPENROUTER_API_KEY and OPENROUTER_MODEL
```

You can also skip `.env` and export the variables directly:

```bash
export OPENROUTER_API_KEY=sk-or-v1-...
export OPENROUTER_MODEL=openai/gpt-4o-mini   # any vision-capable model ID
```

## Run

```bash
uvicorn app.main:app --reload
```

Then open **http://127.0.0.1:8000/docs**:

1. Expand **POST /analyze** and click **Try it out**.
2. Choose your sample image in the `file` field.
3. Click **Execute**. The response body shows the `objects` list.

From the command line:

```bash
curl -F "file=@sample.jpg" http://127.0.0.1:8000/analyze
```

For the real-time demo, open **http://127.0.0.1:8000/live**, click **Start camera**, and point it
at a room. A frame is analysed every few seconds. The **Changes** panel logs objects as they
appear, disappear, or change count. **Upload image** sends a single photo instead.

## Configuration

All settings are environment variables (or lines in `.env`):

| Variable | Default | Meaning |
|---|---|---|
| `OPENROUTER_API_KEY` | (none) | Required. Without it `/analyze` returns 503. |
| `OPENROUTER_MODEL` | `openai/gpt-4o-mini` | Must be a model that accepts images. |
| `STRUCTURED_OUTPUT` | `true` | Ask for JSON-schema output. If the model rejects it, the API retries once with plain-text JSON. |
| `MAX_UPLOAD_MB` | `10` | Larger uploads get 413. |
| `MAX_IMAGE_SIDE` | `1568` | Bigger images are downscaled before sending, which saves tokens and time. |
| `REQUEST_TIMEOUT_S` | `60` | Per-request timeout to OpenRouter. |
| `MAX_RETRIES` | `2` | Retries with backoff on 429, 5xx and network errors. |
| `MAX_CONCURRENCY` | `4` | Maximum simultaneous calls to OpenRouter. |
| `CACHE_SIZE` | `128` | Identical images are answered from memory without another paid call. `0` turns this off. |
| `WS_MIN_INTERVAL_S` | `1.0` | Minimum gap between analyses on one WebSocket. |

## How it works

1. **Validate.** The file type is checked from its bytes, not its name or Content-Type. Only JPEG
   and PNG are accepted, and corrupt files get 400.
2. **Prepare.** Phone photos are rotated upright using their EXIF orientation, then downscaled to
   `MAX_IMAGE_SIDE`.
3. **Ask the model.** The image is sent as a base64 data URL to OpenRouter's chat completions API,
   with a prompt and JSON schema built for inventory work: no people, walls or floors, and
   identical items grouped with a count.
4. **Clean up.** The JSON is parsed even if the model wraps it in code fences or prose. Names are
   lowercased and duplicates merged, and results are sorted by confidence.

### Errors

| Status | When |
|---|---|
| 400 | Empty or undecodable image |
| 413 | Upload too large |
| 415 | Not a JPEG or PNG |
| 429 | OpenRouter rate limit, after retries |
| 502 | Bad API key, no credits, model error, or the model's output wasn't valid JSON |
| 503 | `OPENROUTER_API_KEY` not set |
| 504 | Model timed out |

Every error body is `{"detail": "<message>"}`.

### WebSocket protocol (`/ws/analyze`)

- **Client sends:** binary messages, each one a JPEG or PNG frame. Text messages
  `{"type":"ping"}` and `{"type":"reset"}` (clears change tracking) are also accepted.
- **Server sends:** JSON messages with a `type` field:
  - `ready`: the model, the minimum interval, and the upload limit.
  - `processing`: a frame number has started.
  - `result`: the same fields as `/analyze`, plus `frame`, `skipped_frames`, and
    `changes: {added, removed, changed}`.
  - `error`: a `status` and a `detail`.
  - `pong`
- **Latest frame wins.** If frames arrive while the model is busy, only the newest is analysed,
  so a slow model never builds a backlog. Skipped frames are counted in `skipped_frames`.

## Tests

The tests replace OpenRouter with a mock, so they need no API key or network:

```bash
pip install -r requirements-dev.txt
pytest
```

They cover parsing, merging, caching, downscaling, the structured-output fallback, bad uploads,
the upstream error mapping, the OpenAPI schema, and the WebSocket stream.

## Project layout

```
app/
  main.py        FastAPI app: routes, WebSocket, error handling
  service.py     Shared analysis pipeline, cache, and inventory diff
  openrouter.py  OpenRouter client: prompt, schema, retries, output parsing
  images.py      Upload validation, EXIF rotation, downscaling
  config.py      Settings from environment variables
  schemas.py     Pydantic models (these drive the OpenAPI schema)
  cache.py       In-memory LRU cache
  static/live.html  Real-time webcam demo
tests/test_api.py
```
