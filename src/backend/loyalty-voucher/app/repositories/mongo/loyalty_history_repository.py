from typing import List, Tuple, Optional
from uuid import UUID
from datetime import datetime, timezone
from app.core.database import get_mongo_db
from pymongo.errors import DuplicateKeyError

class LoyaltyHistoryRepository:
    def __init__(self, db=None):
        self._db = (lambda: db) if db is not None else get_mongo_db

    @property
    def collection(self):
        db = self._db()
        if db is None:
            raise RuntimeError("MongoDB connection is not initialized.")
        return db["loyalty_transaction_history"]

    async def get_by_identity(self, identity):
        return await self.collection.find_one({"_id": identity})

    async def find_by_identity(self, identity):
        return await self.get_by_identity(identity)

    async def pending_flight_count(self):
        return await self._db()["loyalty_flight_events"].count_documents({"state": "AWAITING_TICKET_DATA"})

    async def has_redeemed_voucher(self, user_id: UUID, voucher_id: UUID) -> bool:
        record = await self.collection.find_one(
            {
                "user_id": str(user_id),
                "voucher_id": str(voucher_id),
                "transaction_type": "REDEEM_VOUCHER",
            },
            {"_id": 1},
        )
        return record is not None

    async def log_transaction(
        self,
        user_id: UUID,
        transaction_type: str,
        points_change: int,
        balance_after: int,
        description: str,
        voucher_id: Optional[UUID] = None,
        booking_id: Optional[UUID] = None,
        metadata: Optional[dict] = None,
        identity: Optional[str] = None,
    ) -> dict:
        doc = {
            "user_id": str(user_id),
            "transaction_type": transaction_type,
            "points_change": points_change,
            "balance_after": balance_after,
            "description": description,
            "voucher_id": str(voucher_id) if voucher_id else None,
            "booking_id": str(booking_id) if booking_id else None,
            "metadata": metadata or {},
            "timestamp": datetime.now(timezone.utc)
        }
        if identity:
            doc["_id"] = identity
        try:
            res = await self.collection.insert_one(doc)
        except DuplicateKeyError:
            previous = await self.collection.find_one({"_id": identity})
            for field in ("user_id", "transaction_type", "points_change", "balance_after", "metadata"):
                if previous.get(field) != doc.get(field):
                    raise ValueError("Loyalty audit identity was reused with different data")
            return previous
        doc["_id"] = str(res.inserted_id)
        return doc

    async def get_history_by_user(
        self, user_id: UUID, page: int = 1, limit: int = 20
    ) -> Tuple[List[dict], int]:
        query = {"user_id": str(user_id)}
        total = await self.collection.count_documents(query)
        cursor = (
            self.collection.find(query)
            .sort("timestamp", -1)
            .skip((page - 1) * limit)
            .limit(limit)
        )
        items = []
        async for doc in cursor:
            doc["_id"] = str(doc["_id"])
            items.append(doc)
        return items, total
