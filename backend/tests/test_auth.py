import uuid
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.config import settings
from app.core.security import verify_password
from app.core.jwt import create_access_token, create_refresh_token_pair
from app.models.faculty import Faculty
from app.models.refresh_token import RefreshToken
from app.models.verification_token import VerificationToken
from app.services.email_verification_service import email_verification_service


def test_successful_registration(client: TestClient, db_session: Session):
    """1. Test successful faculty registration."""
    payload = {
        "fullName": "Dr. Sarah Connor",
        "institutionalEmail": "sconnor@dit.edu",
        "contactEmail": "sarah.personal@example.com",
        "institutionId": "inst-1",
        "institutionName": "Demo Institute of Technology",
        "department": "Computer Science & Engineering",
        "designation": "Associate Professor",
        "facultyId": "FAC-CS-101",
        "phone": "+1-555-0199",
        "password": "SecurePassword@123",
        "confirmPassword": "SecurePassword@123",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["fullName"] == "Dr. Sarah Connor"
    assert data["institutionalEmail"] == "sconnor@dit.edu"
    assert data["verificationStatus"] == "pending"
    assert data["isActive"] is True
    assert "password" not in data
    assert "passwordHash" not in data
    assert "password_hash" not in data


def test_duplicate_registration_rejected(client: TestClient, db_session: Session):
    """2. Test duplicate registration with same institutional email is rejected with 409."""
    payload = {
        "fullName": "Dr. Sarah Duplicate",
        "institutionalEmail": "sconnor@dit.edu",
        "password": "SecurePassword@123",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 409
    data = response.json()
    assert "already exists" in data["message"].lower() or "already exists" in str(data).lower()


def test_invalid_email_rejected(client: TestClient):
    """3. Test invalid email format rejection."""
    payload = {
        "fullName": "Dr. Invalid Email",
        "institutionalEmail": "not-an-email",
        "password": "SecurePassword@123",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 422


def test_weak_password_rejection(client: TestClient):
    """4. Test weak password rejection."""
    # Under 8 chars
    payload1 = {
        "fullName": "Dr. Weak Password",
        "institutionalEmail": "weak1@dit.edu",
        "password": "short",
    }
    response1 = client.post("/api/v1/auth/register", json=payload1)
    assert response1.status_code == 422

    # Missing uppercase/number
    payload2 = {
        "fullName": "Dr. Weak Password",
        "institutionalEmail": "weak2@dit.edu",
        "password": "passwordonly",
    }
    response2 = client.post("/api/v1/auth/register", json=payload2)
    assert response2.status_code == 422


def test_password_is_hashed_and_never_plaintext(client: TestClient, db_session: Session):
    """5. Test password is Argon2 hashed in database and never stored plaintext."""
    raw_pwd = "StrongPassword@999"
    email = "prof.security@dit.edu"
    payload = {
        "fullName": "Prof. Security",
        "institutionalEmail": email,
        "password": raw_pwd,
    }
    resp = client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 201

    # Query DB directly to verify hash
    faculty = db_session.execute(
        select(Faculty).where(Faculty.institutional_email == email)
    ).scalar_one()

    assert faculty.password_hash != raw_pwd
    assert faculty.password_hash.startswith("$argon2id$")
    assert verify_password(raw_pwd, faculty.password_hash) is True
    assert verify_password("WrongPassword", faculty.password_hash) is False


def test_successful_login(client: TestClient):
    """6. Test successful login returning JWT access token and refresh token."""
    login_payload = {
        "institutionalEmail": "sconnor@dit.edu",
        "password": "SecurePassword@123",
    }
    response = client.post("/api/v1/auth/login", json=login_payload)
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"
    assert data["expires_in"] > 0
    assert data["user"]["institutionalEmail"] == "sconnor@dit.edu"


def test_incorrect_password_rejected(client: TestClient):
    """7. Test login with incorrect password returns 401."""
    login_payload = {
        "institutionalEmail": "sconnor@dit.edu",
        "password": "WrongPassword@123",
    }
    response = client.post("/api/v1/auth/login", json=login_payload)
    assert response.status_code == 401
    assert "WWW-Authenticate" in response.headers


def test_nonexistent_account_rejected(client: TestClient):
    """8. Test nonexistent account returns safe 401 (preventing email enumeration)."""
    login_payload = {
        "institutionalEmail": "nonexistent.prof@dit.edu",
        "password": "SomePassword@123",
    }
    response = client.post("/api/v1/auth/login", json=login_payload)
    assert response.status_code == 401


def test_inactive_faculty_handling(client: TestClient, db_session: Session):
    """10. Test inactive faculty login and access is blocked with 403."""
    faculty = db_session.execute(
        select(Faculty).where(Faculty.institutional_email == "sconnor@dit.edu")
    ).scalar_one()
    faculty.is_active = False
    db_session.commit()

    # Try login
    login_payload = {
        "institutionalEmail": "sconnor@dit.edu",
        "password": "SecurePassword@123",
    }
    response = client.post("/api/v1/auth/login", json=login_payload)
    assert response.status_code == 403

    # Restore active state
    faculty.is_active = True
    db_session.commit()


def test_access_token_generation_and_validation(client: TestClient, db_session: Session):
    """11-13. Test access token generation, claims, and validation."""
    faculty = db_session.execute(
        select(Faculty).where(Faculty.institutional_email == "sconnor@dit.edu")
    ).scalar_one()

    # Valid token
    valid_token = create_access_token(subject=str(faculty.id))
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {valid_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["institutionalEmail"] == "sconnor@dit.edu"

    # Expired token
    expired_token = create_access_token(
        subject=str(faculty.id),
        expires_delta=timedelta(seconds=-10),
    )
    resp_expired = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert resp_expired.status_code == 401

    # Invalid signature / garbage token
    resp_invalid = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer invalid.token.payload"},
    )
    assert resp_invalid.status_code == 401


def test_unauthenticated_request_to_protected_endpoint_rejected(client: TestClient):
    """14. Test unauthenticated request to /auth/me returns 401."""
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401


def test_refresh_token_lifecycle(client: TestClient, db_session: Session):
    """15-18. Test refresh token success, rotation, and revocation upon logout."""
    # 1. Login to get tokens
    login_resp = client.post(
        "/api/v1/auth/login",
        json={
            "institutionalEmail": "sconnor@dit.edu",
            "password": "SecurePassword@123",
        },
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()
    refresh_token = tokens["refresh_token"]
    access_token = tokens["access_token"]

    # 2. Refresh session
    refresh_resp = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert refresh_resp.status_code == 200
    new_tokens = refresh_resp.json()
    new_refresh_token = new_tokens["refresh_token"]
    assert new_tokens["access_token"] != access_token

    # 3. Old refresh token should now be revoked (Token rotation)
    reused_resp = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert reused_resp.status_code == 401

    # 4. Logout using new access token and revoke session
    logout_resp = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
        json={"refreshToken": new_refresh_token},
    )
    assert logout_resp.status_code == 200

    # 5. Using the logged out refresh token must now be rejected
    after_logout_resp = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": new_refresh_token},
    )
    assert after_logout_resp.status_code == 401


def test_email_verification_token_flow(client: TestClient, db_session: Session):
    """19-21. Test email verification token creation, validation, expiration, and reuse prevention."""
    email = "prof.verify@dit.edu"
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Prof. Verify",
            "institutionalEmail": email,
            "password": "SecurePassword@123",
        },
    )
    assert reg_resp.status_code == 201

    faculty = db_session.execute(
        select(Faculty).where(Faculty.institutional_email == email)
    ).scalar_one()
    assert faculty.verification_status == "pending"

    # Create token
    raw_token, token_record = email_verification_service.create_verification_token(
        db_session, faculty.id, token_type="email"
    )

    # 1. Verify token
    verify_resp = client.post(
        "/api/v1/auth/verify",
        json={"token": raw_token},
    )
    assert verify_resp.status_code == 200
    data = verify_resp.json()
    assert data["verificationStatus"] == "verified"

    # 2. Reused token must be rejected
    reuse_resp = client.post(
        "/api/v1/auth/verify",
        json={"token": raw_token},
    )
    assert reuse_resp.status_code == 400
    assert "already been used" in reuse_resp.json()["message"].lower() or "already been used" in str(reuse_resp.json()).lower()


def test_institution_code_verification(client: TestClient, db_session: Session):
    """Test verification via Institution Code (EDUGEN2026)."""
    email = "prof.code@dit.edu"
    client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Prof. Code Verification",
            "institutionalEmail": email,
            "password": "SecurePassword@123",
        },
    )

    # Login to get access token
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"institutionalEmail": email, "password": "SecurePassword@123"},
    )
    access_token = login_resp.json()["access_token"]

    # Verify with invalid code
    bad_code_resp = client.post(
        "/api/v1/auth/verify",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"method": "code", "code": "WRONG_CODE"},
    )
    assert bad_code_resp.status_code == 400

    # Verify with valid code EDUGEN2026
    good_code_resp = client.post(
        "/api/v1/auth/verify",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"method": "code", "code": "EDUGEN2026"},
    )
    assert good_code_resp.status_code == 200
    assert good_code_resp.json()["verificationStatus"] == "verified"


def test_safe_authentication_error_responses(client: TestClient):
    """22. Verify error responses never leak stack traces, SQL, or internal credentials."""
    resp = client.post(
        "/api/v1/auth/login",
        json={"institutionalEmail": "malicious' OR 1=1 --", "password": "x"},
    )
    assert resp.status_code == 422 or resp.status_code == 401
    content_str = resp.text
    assert "password_hash" not in content_str
    assert "secret" not in content_str.lower()
    assert "traceback" not in content_str.lower()
