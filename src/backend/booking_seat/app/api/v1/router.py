from fastapi import APIRouter

from src.backend.booking_seat.app.api.v1.bookings import router as bookings_router
from src.backend.booking_seat.app.api.v1.seats import router as seats_router
from src.backend.booking_seat.app.api.v1.tickets import router as tickets_router

router = APIRouter(prefix="/api/v1")
router.include_router(seats_router)
router.include_router(bookings_router)
router.include_router(tickets_router)
