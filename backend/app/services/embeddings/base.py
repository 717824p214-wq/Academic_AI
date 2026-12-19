from abc import ABC, abstractmethod
from typing import List


class BaseEmbeddingProvider(ABC):
    """
    Abstract interface for vector embedding providers (Module B12-C).
    Enforces a strict provider-agnostic contract decoupling embedding generation
    from specific AI services (e.g., Mock vs Gemini).
    """

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Returns the unique identifier for the provider (e.g., 'mock', 'gemini')."""
        pass

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Returns the model identifier for this embedding provider."""
        pass

    @property
    @abstractmethod
    def dimensions(self) -> int:
        """Returns the output vector dimensionality (e.g., 768)."""
        pass

    @abstractmethod
    def embed_text(self, text: str) -> List[float]:
        """
        Generates a vector embedding for a single normalized text chunk.
        
        Args:
            text: The normalized academic chunk text.
            
        Returns:
            A list of floats with length equal to self.dimensions.
        """
        pass

    @abstractmethod
    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        """
        Generates vector embeddings for a batch of normalized text chunks.
        Preserves input/output order.
        
        Args:
            texts: List of normalized text chunks.
            
        Returns:
            List of embedding vectors, each of length equal to self.dimensions.
        """
        pass
