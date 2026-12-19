from abc import ABC, abstractmethod
from typing import Dict, Any, Optional
from app.schemas.ai_generation import AIGenerationRequest


class BaseAIProvider(ABC):
    """
    Abstract interface for AI content generation providers.
    Enforces a strict provider-agnostic contract so that future production providers
    (e.g., Gemini) can be plugged in without changing the service or API layers.
    """

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Returns the unique identifier for the provider (e.g., 'mock', 'gemini')."""
        pass

    @property
    @abstractmethod
    def default_model(self) -> str:
        """Returns the default model identifier for this provider."""
        pass

    @abstractmethod
    def generate(
        self,
        request: AIGenerationRequest,
        context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Generates structured academic content matching the requested content_type.
        
        Args:
            request: The validated generation parameters.
            context: Optional contextual parameters (course info, document summaries, etc.).
            
        Returns:
            Dictionary with keys:
            - content: Structured dict matching B8/B9 content schemas.
            - metadata: Dict of runtime generation parameters.
            - warnings: List of warning strings.
            - provider: Provider name string.
            - model: Model identifier string.
            - usage: Dict with token usage counts.
        """
        pass
