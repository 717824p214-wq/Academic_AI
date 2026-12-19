from typing import Optional, Dict, Any, List
from app.core.config import settings

# Disallowed personal/consumer email providers
DISALLOWED_CONSUMER_DOMAINS = {
    "gmail.com",
    "yahoo.com",
    "outlook.com",
    "hotmail.com",
    "icloud.com",
    "aol.com",
    "mail.com",
    "proton.me",
    "protonmail.com",
    "zoho.com",
}

# Recognized academic top-level and second-level domain suffixes
ACADEMIC_DOMAIN_SUFFIXES = (
    ".edu",
    ".ac.in",
    ".edu.in",
    ".ac.uk",
    ".edu.au",
    ".res.in",
    ".edu.sg",
    ".ac.nz",
)

# Known institutions (aligned with frontend configuration in src/data/mockInstitutions.ts)
KNOWN_INSTITUTIONS: List[Dict[str, Any]] = [
    {
        "id": "inst-1",
        "name": "Demo Institute of Technology (DIT)",
        "code": "DIT-TECH",
        "email_domains": ["edugen.demo", "dit.edu", "dit.ac.in"],
    },
    {
        "id": "inst-2",
        "name": "Demo University Department of Academic Sciences",
        "code": "DEMO-UNIV",
        "email_domains": ["demouniv.edu", "university.ac.in"],
    },
    {
        "id": "inst-3",
        "name": "Demo College of Engineering & Research",
        "code": "DCER-ENG",
        "email_domains": ["dcer.edu", "college.edu"],
    },
    {
        "id": "inst-4",
        "name": "National Polytechnic & Applied Sciences",
        "code": "NPAS-EDU",
        "email_domains": ["npas.ac.in", "polytech.edu"],
    },
]


class InstitutionVerificationService:
    """
    Evaluates institutional accreditation and eligibility for faculty accounts.
    Enforces faculty-only access by verifying institutional domains and verification codes.
    """

    def __init__(self, default_code: Optional[str] = None):
        self.default_code = default_code or settings.DEFAULT_VERIFICATION_CODE

    def extract_domain(self, email: str) -> str:
        """Extracts and normalizes the domain from an email address."""
        if not email or "@" not in email:
            return ""
        return email.strip().lower().split("@")[1]

    def is_consumer_domain(self, email: str) -> bool:
        """Checks if the email uses a consumer email provider."""
        domain = self.extract_domain(email)
        return domain in DISALLOWED_CONSUMER_DOMAINS

    def check_institutional_email(self, email: str) -> Dict[str, Any]:
        """
        Validates whether an email address belongs to an accredited academic institution.
        """
        domain = self.extract_domain(email)
        if not domain:
            return {
                "is_institutional": False,
                "domain": "",
                "reason": "Invalid email address format.",
            }

        if self.is_consumer_domain(email):
            return {
                "is_institutional": False,
                "domain": domain,
                "reason": f"Consumer email domain ({domain}) cannot be used for automatic institutional verification. Please use your official university or college email, or verify via Institution Code.",
            }

        # Check against known accredited institutions
        for inst in KNOWN_INSTITUTIONS:
            for d in inst["email_domains"]:
                if domain == d or domain.endswith("." + d):
                    return {
                        "is_institutional": True,
                        "domain": domain,
                        "institution_id": inst["id"],
                        "institution_name": inst["name"],
                    }

        # Generic academic TLD check (.edu, .ac.in, etc.)
        if any(domain.endswith(suffix) for suffix in ACADEMIC_DOMAIN_SUFFIXES) or (
            ".univ." in domain or ".college." in domain or "edugen.demo" in domain
        ):
            return {
                "is_institutional": True,
                "domain": domain,
                "institution_id": "inst-academic",
                "institution_name": f"Accredited Academic Institution ({domain})",
            }

        return {
            "is_institutional": False,
            "domain": domain,
            "reason": f"Domain ({domain}) was not recognized as an accredited academic institution. Use institutional verification code or an institutional email ending with .edu or .ac.in.",
        }

    def verify_institution_code(self, code: str) -> Dict[str, Any]:
        """
        Validates an institutional verification code or master department token.
        """
        if not code:
            return {
                "is_valid": False,
                "reason": "Institution verification code is required.",
            }

        normalized_code = code.strip().upper()

        # Check default master test code
        if normalized_code == self.default_code.upper():
            return {
                "is_valid": True,
                "institution_name": "Demo Institute of Technology (DIT)",
                "institution_id": "inst-1",
            }

        # Check known institution-specific codes
        for inst in KNOWN_INSTITUTIONS:
            if inst["code"].upper() == normalized_code:
                return {
                    "is_valid": True,
                    "institution_name": inst["name"],
                    "institution_id": inst["id"],
                }

        return {
            "is_valid": False,
            "reason": f"Invalid institution verification code '{code}'. Please check with your department coordinator.",
        }


institution_service = InstitutionVerificationService()
