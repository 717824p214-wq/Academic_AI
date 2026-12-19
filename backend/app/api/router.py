from fastapi import APIRouter
from app.api.v1.endpoints import (
    health,
    auth,
    faculty,
    notifications,
    courses,
    course_structure,
    source_documents,
    contents,
    ai_generation,
    retrieval,
)

# Central API Router with API version prefix /api/v1
api_router = APIRouter(prefix="/api/v1")

# System & Infrastructure Endpoints
api_router.include_router(health.router)

# Module B2: Faculty Authentication & Institutional Verification
api_router.include_router(auth.router)

# Module B3: Faculty Profile, Settings & Notifications
api_router.include_router(faculty.router)
api_router.include_router(notifications.router)

# Module B4: Course Management
api_router.include_router(courses.router)

# Module B5: Course Structure (Units, Topics, Outcomes, Bloom, References, Resources)
api_router.include_router(course_structure.router)

# Module B6: Source Documents & PDF Management
api_router.include_router(source_documents.router)

# Module B7: Content Database & CRUD
api_router.include_router(contents.router)

# Module B11: AI Content Generation
api_router.include_router(ai_generation.router)

# Module B12-D: Semantic Vector Retrieval
api_router.include_router(retrieval.router)

# =====================================================================
# Future Modular Routers (B3-B14 Extension Points):
# =====================================================================
# from app.api.v1.endpoints import faculty   # B3: Faculty Profile & Settings
# from app.api.v1.endpoints import courses   # B4: Course Management
# from app.api.v1.endpoints import syllabus  # B5: Units, Topics & Outcomes
# from app.api.v1.endpoints import documents # B6: PDF & Document Uploads
# from app.api.v1.endpoints import content   # B7 & B8: Academic Content & Questions
# from app.api.v1.endpoints import exports   # B14: PDF Export & Generation
#
# api_router.include_router(auth.router)
# api_router.include_router(faculty.router)
# api_router.include_router(courses.router)
# api_router.include_router(syllabus.router)
# api_router.include_router(documents.router)
# api_router.include_router(content.router)
# api_router.include_router(exports.router)
# =====================================================================
