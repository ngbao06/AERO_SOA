#!/bin/bash
set -e

# Đọc mật khẩu từ biến môi trường của container
FLIGHT_PASS="${POSTGRES_FLIGHT_PASSWORD:-flight_dev_secret_123}"
BOOKING_PASS="${POSTGRES_BOOKING_PASSWORD:-booking_dev_secret_123}"
LOYALTY_PASS="${POSTGRES_LOYALTY_PASSWORD:-loyalty_dev_secret_123}"
IDENTITY_PASS="${POSTGRES_IDENTITY_PASSWORD:-identity_dev_secret_123}"
PAYMENT_PASS="${POSTGRES_PAYMENT_PASSWORD:-payment_dev_secret_123}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE flight_db;
    CREATE DATABASE booking_db;
    CREATE DATABASE loyalty_db;
    CREATE DATABASE identity_db;
    CREATE DATABASE payment_db;

    CREATE USER flight_user WITH ENCRYPTED PASSWORD '$FLIGHT_PASS';
    CREATE USER booking_user WITH ENCRYPTED PASSWORD '$BOOKING_PASS';
    CREATE USER loyalty_user WITH ENCRYPTED PASSWORD '$LOYALTY_PASS';
    CREATE USER identity_user WITH ENCRYPTED PASSWORD '$IDENTITY_PASS';
    CREATE USER payment_user WITH ENCRYPTED PASSWORD '$PAYMENT_PASS';

    GRANT ALL PRIVILEGES ON DATABASE flight_db TO flight_user;
    GRANT ALL PRIVILEGES ON DATABASE booking_db TO booking_user;
    GRANT ALL PRIVILEGES ON DATABASE loyalty_db TO loyalty_user;
    GRANT ALL PRIVILEGES ON DATABASE identity_db TO identity_user;
    GRANT ALL PRIVILEGES ON DATABASE payment_db TO payment_user;

    ALTER DATABASE flight_db OWNER TO flight_user;
    ALTER DATABASE booking_db OWNER TO booking_user;
    ALTER DATABASE loyalty_db OWNER TO loyalty_user;
    ALTER DATABASE identity_db OWNER TO identity_user;
    ALTER DATABASE payment_db OWNER TO payment_user;
EOSQL