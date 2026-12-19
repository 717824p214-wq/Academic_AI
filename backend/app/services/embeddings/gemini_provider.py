import os
import json
import logging
import urllib.request
import urllib.error
from typing import List, Optional
from fastapi import HTTPException, status

from app.core.config import settings
from app.services.embeddings.base import BaseEmbeddingProvider

logger = logging.getLogger("edugen.gemini_embedding_provider")


class GeminiEmbeddingProvider(BaseEmbeddingProvider):
    """
    Real Google Gemini Embedding Provider implementing the BaseEmbeddingProvider abstraction.
    Uses verified Gemini embedding models (e.g., gemini-embedding-001) with explicit outputDimensionality.
    
    Guarantees:
    - Never accepts API keys from client requests.
    - Uses server-side GEMINI_API_KEY from environment or settings.
    - Never exposes or logs secrets, API keys, or raw headers.
    - Validates returned vector dimensions against configured dimensionality.
    - Handles timeouts, rate limits (429), and upstream HTTP errors safely with mapped exceptions.
    - Strictly rejects empty text strings before sending network requests.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        model_name: Optional[str] = None,
        dimensions: Optional[int] = None,
        base_url: Optional[str] = None,
        timeout_seconds: Optional[int] = None,
    ):
        self._api_key = api_key or getattr(settings, "GEMINI_API_KEY", None) or os.environ.get("GEMINI_API_KEY")
        self._model_name = model_name or getattr(settings, "EMBEDDING_MODEL", "gemini-embedding-001")
        self._dimensions = dimensions or getattr(settings, "EMBEDDING_DIMENSIONS", 768)
        self._base_url = (base_url or getattr(settings, "GEMINI_API_BASE_URL", "https://generativelanguage.googleapis.com/v1beta")).rstrip("/")
        self._timeout_seconds = timeout_seconds or getattr(settings, "EMBEDDING_TIMEOUT_SECONDS", 30)

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimensions(self) -> int:
        return self._dimensions

    def is_configured(self) -> bool:
        return bool(self._api_key and self._api_key.strip())

    def _validate_configuration(self) -> None:
        if not self._api_key or not self._api_key.strip():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Gemini embedding provider is not configured: server-side GEMINI_API_KEY is missing.",
            )

    def embed_text(self, text: str) -> List[float]:
        """
        Calls Gemini embedContent API to generate an embedding vector for normalized text.
        """
        if not text or not text.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot generate embedding for empty text.",
            )

        self._validate_configuration()

        clean_model = self._model_name.replace("models/", "")
        endpoint_url = f"{self._base_url}/models/{clean_model}:embedContent?key={self._api_key}"

        payload = {
            "content": {
                "parts": [{"text": text}]
            },
            "outputDimensionality": self._dimensions,
        }

        body_bytes = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            endpoint_url,
            data=body_bytes,
            headers={
                "Content-Type": "application/json",
                "User-Agent": "EduGen-Backend/1.0",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=self._timeout_seconds) as response:
                resp_bytes = response.read()
                resp_json = json.loads(resp_bytes.decode("utf-8"))

                embedding_obj = resp_json.get("embedding", {})
                values = embedding_obj.get("values", [])

                if not values or not isinstance(values, list):
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="Upstream embedding service returned malformed vector data.",
                    )

                if len(values) != self._dimensions:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"Embedding dimension mismatch: expected {self._dimensions}, got {len(values)}.",
                    )

                return values

        except urllib.error.HTTPError as e:
            logger.error(f"Gemini embedding API HTTP error {e.code}")
            if e.code == 429:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Gemini embedding API rate limit reached. Please try again shortly.",
                )
            elif e.code in (401, 403):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Authentication failed with the embedding provider.",
                )
            elif e.code == 503:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Gemini embedding service is temporarily unavailable. Please try again later.",
                )
            else:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Upstream embedding service returned error code {e.code}.",
                )
        except urllib.error.URLError as e:
            logger.error(f"Gemini embedding network/timeout error: {str(e.reason)}")
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Embedding service timed out or could not be reached.",
            )
        except json.JSONDecodeError:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Embedding service returned invalid JSON response.",
            )

    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_text(t) for t in texts]
