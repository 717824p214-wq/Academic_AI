from app.core.config import Settings


def test_settings_load_defaults():
    """Verify application configuration loads with expected defaults."""
    cfg = Settings()
    assert cfg.APP_NAME == "EduGen Faculty API"
    assert cfg.API_V1_PREFIX == "/api/v1"
    assert cfg.VERSION == "1.0.0"
    assert cfg.JWT_ALGORITHM == "HS256"
    assert isinstance(cfg.CORS_ORIGINS, list)
    assert len(cfg.CORS_ORIGINS) > 0


def test_cors_origins_parsing():
    """Verify CORS origins string is parsed into a clean list."""
    cfg = Settings(CORS_ORIGINS="http://localhost:5173, http://example.com,http://test.edu")
    assert isinstance(cfg.CORS_ORIGINS, list)
    assert "http://localhost:5173" in cfg.CORS_ORIGINS
    assert "http://example.com" in cfg.CORS_ORIGINS
    assert "http://test.edu" in cfg.CORS_ORIGINS


def test_environment_helper_properties():
    """Verify environment detection properties."""
    dev_cfg = Settings(APP_ENV="development")
    assert dev_cfg.is_production is False

    prod_cfg = Settings(APP_ENV="production")
    assert prod_cfg.is_production is True
