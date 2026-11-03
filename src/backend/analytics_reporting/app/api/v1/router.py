from fastapi import APIRouter

from src.backend.analytics_reporting.app.api.v1.reports import router as reports_router

router = APIRouter(prefix="/api/v1")
router.include_router(reports_router)
