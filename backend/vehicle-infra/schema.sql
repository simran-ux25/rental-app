-- RideX schema: safe to run on an empty server. It drops nothing.
-- IF NOT EXISTS means existing tables are NOT altered.
-- The services expect the MySQL server time zone to be UTC (--default-time-zone=+00:00).

CREATE DATABASE IF NOT EXISTS rental_auth CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS rental_inventory CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS operator_svc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS vehicle_tracking CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ===================== rental_auth =====================
USE rental_auth;

CREATE TABLE IF NOT EXISTS users (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(100) NOT NULL,
  date_of_birth  DATE NOT NULL,
  email          VARCHAR(255) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('OWNER','RENTER','OPERATOR') NOT NULL,
  account_status ENUM('ACTIVE','BLOCKED','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email (email),
  UNIQUE KEY uq_phone (phone)
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token (token_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS login_otps (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  otp_hash   VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked    BOOLEAN NOT NULL DEFAULT FALSE,
  replaced_by_token_hash VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_token_hash (token_hash),
  INDEX idx_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS email_change_otps (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  new_email  VARCHAR(255) NOT NULL,
  otp_hash   VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ===================== rental_inventory =====================
USE rental_inventory;

CREATE TABLE IF NOT EXISTS cities (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vehicles (
  id                  BINARY(16) PRIMARY KEY,
  user_id             BIGINT UNSIGNED NOT NULL,
  city_id             INT NOT NULL,
  name                VARCHAR(150) NOT NULL,
  registration_number VARCHAR(20) NOT NULL UNIQUE,
  manufacture_year    YEAR NOT NULL,
  fuel_type           ENUM('FUEL','ELECTRIC') NOT NULL,
  price_per_hour      DECIMAL(10,2) NOT NULL,
  booking_status      ENUM('AVAILABLE','RESERVED','BOOKED') NOT NULL DEFAULT 'AVAILABLE',
  owner_status        ENUM('ACTIVE','MAINTENANCE','DELETED') NOT NULL DEFAULT 'ACTIVE',
  deposit_required    BOOLEAN NOT NULL DEFAULT FALSE,
  deposit_amount      DECIMAL(10,2) NOT NULL DEFAULT 0,
  pickup_location     VARCHAR(150) NOT NULL DEFAULT '',
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vehicle_user (user_id),
  INDEX idx_vehicle_search (city_id, booking_status, owner_status, name),
  FOREIGN KEY (city_id) REFERENCES cities(id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id         BINARY(16) PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  owner_id   BIGINT UNSIGNED NOT NULL,
  vehicle_id BINARY(16) NOT NULL,
  status     ENUM('LOCKED','CONFIRMED','CANCELLED','EXPIRED') NOT NULL,
  start_time DATETIME NOT NULL,
  end_time   DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_booking_vehicle (vehicle_id, start_time),
  INDEX idx_booking_status_expiry (status, expires_at),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);

-- ===================== operator_svc =====================
USE operator_svc;

CREATE TABLE IF NOT EXISTS vehicle_inspections (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  booking_id     VARCHAR(100) NOT NULL UNIQUE,
  vehicle_id     VARCHAR(100) NOT NULL,
  start_time     DATETIME NOT NULL,
  end_time       DATETIME NOT NULL,
  start_uploaded BOOLEAN NOT NULL DEFAULT FALSE,
  end_uploaded   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ===================== vehicle_tracking =====================
USE vehicle_tracking;

CREATE TABLE IF NOT EXISTS booking_tracking (
  booking_id     VARCHAR(255) PRIMARY KEY,
  vehicle_id     VARCHAR(255) NOT NULL,
  user_id        VARCHAR(255) NOT NULL,
  current_lat    DECIMAL(10,7),
  current_lng    DECIMAL(10,7),
  total_km       DECIMAL(10,4) NOT NULL DEFAULT 0,
  alert_90_sent  BOOLEAN NOT NULL DEFAULT FALSE,
  alert_100_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

USE rental_inventory;
INSERT IGNORE INTO cities (name) VALUES ('Pune');
