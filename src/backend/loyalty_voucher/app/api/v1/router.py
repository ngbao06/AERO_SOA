from fastapi import APIRouter

from src.backend.loyalty_voucher.app.api.v1.loyalty import router as loyalty_router
from src.backend.loyalty_voucher.app.api.v1.tier_rules import router as tier_rules_router
from src.backend.loyalty_voucher.app.api.v1.vouchers import router as vouchers_router

router = APIRouter(prefix="/api/v1")
router.include_router(loyalty_router)
router.include_router(vouchers_router)
router.include_router(tier_rules_router)
