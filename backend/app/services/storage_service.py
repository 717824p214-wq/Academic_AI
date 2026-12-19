import os
import shutil
import logging
from abc import ABC, abstractmethod
from typing import BinaryIO, Optional, Union
from pathlib import Path

from app.core.config import settings

logger = logging.getLogger("edugen.storage")


class BaseStorageService(ABC):
    """
    Abstract interface for object/file storage backend.
    Decouples storage operations (upload, download, delete, exists)
    from API and service layers.
    """

    @abstractmethod
    def save(self, storage_key: str, data: Union[bytes, BinaryIO]) -> str:
        """
        Saves binary data or stream to the given storage_key.
        Returns the saved storage_key.
        """
        pass

    @abstractmethod
    def get(self, storage_key: str) -> Optional[bytes]:
        """
        Retrieves binary data for the given storage_key.
        Returns None if not found.
        """
        pass

    @abstractmethod
    def get_stream(self, storage_key: str):
        """
        Returns an open file-like stream or reader for the given storage_key.
        """
        pass

    @abstractmethod
    def delete(self, storage_key: str) -> bool:
        """
        Deletes the file at storage_key.
        Returns True if deleted or did not exist, False on failure.
        """
        pass

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """
        Checks if file exists at storage_key.
        """
        pass

    @abstractmethod
    def get_size(self, storage_key: str) -> int:
        """
        Returns size in bytes of the stored file.
        """
        pass


class LocalFileSystemStorageService(BaseStorageService):
    """
    Local file system storage adapter.
    Stores files securely under a configured base path, preventing path traversal.
    """

    def __init__(self, base_path: Optional[str] = None):
        self.base_path = Path(base_path or settings.LOCAL_STORAGE_PATH).resolve()
        self.base_path.mkdir(parents=True, exist_ok=True)

    def _resolve_safe_path(self, storage_key: str) -> Path:
        # Prevent path traversal attacks
        clean_key = storage_key.lstrip("/").replace("\\", "/")
        target_path = (self.base_path / clean_key).resolve()
        if not str(target_path).startswith(str(self.base_path)):
            raise ValueError("Path traversal attempt detected in storage key")
        return target_path

    def save(self, storage_key: str, data: Union[bytes, BinaryIO]) -> str:
        target_path = self._resolve_safe_path(storage_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)

        if isinstance(data, (bytes, bytearray)):
            with open(target_path, "wb") as f:
                f.write(data)
        else:
            with open(target_path, "wb") as f:
                shutil.copyfileobj(data, f)

        logger.info(f"File stored successfully at {storage_key}")
        return storage_key

    def get(self, storage_key: str) -> Optional[bytes]:
        target_path = self._resolve_safe_path(storage_key)
        if not target_path.is_file():
            return None
        with open(target_path, "rb") as f:
            return f.read()

    def get_stream(self, storage_key: str):
        target_path = self._resolve_safe_path(storage_key)
        if not target_path.is_file():
            raise FileNotFoundError(f"File not found: {storage_key}")
        return open(target_path, "rb")

    def delete(self, storage_key: str) -> bool:
        try:
            target_path = self._resolve_safe_path(storage_key)
            if target_path.is_file():
                target_path.unlink()
                logger.info(f"File deleted successfully: {storage_key}")
            return True
        except Exception as e:
            logger.error(f"Failed to delete storage file {storage_key}: {e}")
            return False

    def exists(self, storage_key: str) -> bool:
        try:
            target_path = self._resolve_safe_path(storage_key)
            return target_path.is_file()
        except Exception:
            return False

    def get_size(self, storage_key: str) -> int:
        target_path = self._resolve_safe_path(storage_key)
        if target_path.is_file():
            return target_path.stat().st_size
        return 0


def get_storage_service() -> BaseStorageService:
    """
    Factory function returning the configured storage service adapter.
    Defaults to LocalFileSystemStorageService. Can be extended to Supabase/S3.
    """
    backend = settings.STORAGE_BACKEND.lower()
    if backend == "local":
        return LocalFileSystemStorageService()
    # Fallback to local
    return LocalFileSystemStorageService()


storage_service = get_storage_service()
