-- Minimal test schema, inferred from the queries in booking.service.ts
CREATE TABLE vehicles (id BINARY(16) PRIMARY KEY, user_id INT NOT NULL);
CREATE TABLE bookings (
  id BINARY(16) PRIMARY KEY, user_id INT NOT NULL, vehicle_id BINARY(16) NOT NULL, owner_id INT NOT NULL,
  status VARCHAR(16) NOT NULL, expires_at DATETIME NOT NULL, start_time DATETIME NOT NULL, end_time DATETIME NOT NULL
);
