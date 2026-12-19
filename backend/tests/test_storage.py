import os
import io
import uuid
import pytest
from app.services.storage_service import LocalFileSystemStorageService


@pytest.fixture
def temp_storage(tmp_path):
    storage_dir = tmp_path / "test_storage"
    return LocalFileSystemStorageService(base_path=str(storage_dir))


def test_storage_save_and_get_bytes(temp_storage):
    key = "faculty/123/documents/test.pdf"
    content = b"%PDF-1.4 test content"
    saved_key = temp_storage.save(key, content)
    assert saved_key == key

    retrieved = temp_storage.get(key)
    assert retrieved == content
    assert temp_storage.exists(key) is True
    assert temp_storage.get_size(key) == len(content)


def test_storage_save_stream(temp_storage):
    key = "faculty/123/documents/stream.pdf"
    content = b"%PDF-1.4 stream content test"
    stream = io.BytesIO(content)

    temp_storage.save(key, stream)
    retrieved = temp_storage.get(key)
    assert retrieved == content


def test_storage_delete(temp_storage):
    key = "faculty/123/documents/to_delete.pdf"
    temp_storage.save(key, b"%PDF-1.4 delete me")
    assert temp_storage.exists(key) is True

    deleted = temp_storage.delete(key)
    assert deleted is True
    assert temp_storage.exists(key) is False
    assert temp_storage.get(key) is None


def test_storage_path_traversal_protection(temp_storage):
    unsafe_key = "../../../etc/passwd"
    with pytest.raises(ValueError, match="Path traversal"):
        temp_storage.save(unsafe_key, b"malicious")


def test_storage_get_nonexistent(temp_storage):
    assert temp_storage.get("nonexistent.pdf") is None
    assert temp_storage.exists("nonexistent.pdf") is False
    assert temp_storage.get_size("nonexistent.pdf") == 0
