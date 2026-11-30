import os

# Provide deterministic defaults for offline unit/ASGI test execution before Settings() loads.
os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017/reporting_test")
os.environ.setdefault("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/")
