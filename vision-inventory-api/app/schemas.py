"""Request / response models. These drive the OpenAPI schema shown in Swagger UI."""

from pydantic import BaseModel, Field


class DetectedObject(BaseModel):
    name: str = Field(..., description="Short, lowercase, singular object name.", examples=["chair"])
    quantity: int = Field(1, ge=1, description="How many of this object are visible.", examples=[4])
    confidence: float | None = Field(
        None, ge=0, le=1, description="Model's self-reported confidence, 0 to 1.", examples=[0.92]
    )
    category: str | None = Field(None, description="Broad inventory category.", examples=["furniture"])


class ImageInfo(BaseModel):
    format: str = Field(..., examples=["jpeg"])
    width: int = Field(..., examples=[1568])
    height: int = Field(..., examples=[1045])
    sha256: str = Field(..., description="Hash of the processed image (used for caching).")


class AnalyzeResponse(BaseModel):
    objects: list[DetectedObject]
    model: str = Field(..., description="OpenRouter model that produced the result.")
    image: ImageInfo
    processing_ms: int = Field(..., description="Server-side processing time in milliseconds.")
    cached: bool = Field(False, description="True when served from the in-memory cache.")

    model_config = {
        "json_schema_extra": {
            "example": {
                "objects": [
                    {"name": "chair", "quantity": 4, "confidence": 0.95, "category": "furniture"},
                    {"name": "table", "quantity": 1, "confidence": 0.97, "category": "furniture"},
                    {"name": "lamp", "quantity": 1, "confidence": 0.81, "category": "lighting"},
                ],
                "model": "openai/gpt-4o-mini",
                "image": {"format": "jpeg", "width": 1568, "height": 1045, "sha256": "3f1c…"},
                "processing_ms": 2310,
                "cached": False,
            }
        }
    }


class ErrorResponse(BaseModel):
    detail: str


class HealthResponse(BaseModel):
    status: str = Field(..., examples=["ok"])
    model: str
    api_key_configured: bool
