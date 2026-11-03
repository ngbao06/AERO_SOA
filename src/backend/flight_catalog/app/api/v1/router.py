from fastapi import APIRouter

from src.backend.flight_catalog.app.api.v1.airlines import router as airlines_router
from src.backend.flight_catalog.app.api.v1.airports import router as airports_router
from src.backend.flight_catalog.app.api.v1.flights import router as flights_router
from src.backend.flight_catalog.app.api.v1.planes import router as planes_router

router = APIRouter(prefix="/api/v1")
router.include_router(flights_router)
router.include_router(airports_router)
router.include_router(airlines_router)
router.include_router(planes_router)
