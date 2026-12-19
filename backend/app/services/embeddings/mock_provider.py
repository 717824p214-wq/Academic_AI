import hashlib
import math
from typing import List
from fastapi import HTTPException, status

from app.services.embeddings.base import BaseEmbeddingProvider


class MockEmbeddingProvider(BaseEmbeddingProvider):
    """
    Deterministic Mock Embedding Provider for Module B12-C testing and offline environments.
    
    Guarantees:
    - Same normalized text + same model/dimensions = exact same vector output.
    - Uses SHA-256 cryptographic hashing to derive float values (never random and never Python hash()).
    - Returns unit-normalized float vectors of configured dimensionality.
    - Strictly rejects empty text strings.
    - Preserves input/output order in batch processing.
    """

    def __init__(
        self,
        model_name: str = "mock-embedding-v1",
        dimensions: int = 768,
    ):
        if dimensions <= 0:
            raise ValueError("MockEmbeddingProvider dimensions must be greater than 0")
        self._model_name = model_name
        self._dimensions = dimensions

    @property
    def provider_name(self) -> str:
        return "mock"

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimensions(self) -> int:
        return self._dimensions

    def _derive_vector(self, text: str) -> List[float]:
        """
        Derives a deterministic unit-normalized float vector of length `self._dimensions`
        from input text using SHA-256 hash chaining.
        """
        if not text or not text.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot generate embedding for empty text.",
            )

        vector: List[float] = []
        counter = 0
        norm_sq = 0.0

        while len(vector) < self._dimensions:
            seed = f"{self._model_name}:{counter}:{text}"
            digest = hashlib.sha256(seed.encode("utf-8")).digest()
            # Unpack 4-byte big-endian integers and map to float in [-1.0, 1.0]
            for i in range(0, len(digest), 4):
                if len(vector) >= self._dimensions:
                    break
                val_int = int.from_bytes(digest[i:i+4], byteorder="big", signed=True)
                val_float = val_int / 2147483648.0
                vector.append(val_float)
                norm_sq += val_float * val_float
            counter += 1

        # L2-normalize vector so dot products correspond to cosine similarity
        norm = math.sqrt(norm_sq) if norm_sq > 0 else 1.0
        normalized_vector = [round(v / norm, 6) for v in vector]
        return normalized_vector

    def embed_text(self, text: str) -> List[float]:
        return self._derive_vector(text)

    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_text(t) for t in texts]
