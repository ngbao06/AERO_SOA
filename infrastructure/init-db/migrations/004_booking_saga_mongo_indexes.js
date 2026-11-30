// Additive migration for Mongo volumes created before 06_init_mongo.js used Java field names.
// Run with mongosh as the local Mongo admin; never drop legacy indexes or data here.
const bookingDatabase = db.getSiblingDB(process.env.MONGO_BOOKING_DB || 'booking_mongo');
bookingDatabase.saga_instance_states.createIndex(
  { bookingId: 1 }, { name: 'idx_saga_booking_id' });
bookingDatabase.saga_instance_states.createIndex(
  { state: 1, updatedAt: 1 }, { name: 'idx_saga_state_updated_at' });
