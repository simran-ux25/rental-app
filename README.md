# RideX: vehicle rental microservices (local Kubernetes)

Nine TypeScript services behind an API gateway, with MySQL, Redis, Kafka and MinIO. Payment is simulated.

## Deploy
See `backend/vehicle-rental-learnn/vehicle-rental-learn/README.md`.

## WebSocket
Connect to `/api/location/ws` through the gateway with `Authorization: Bearer <token>` (browsers: subprotocols `["bearer", token]`).
- Renter or operator sends location updates.
- Owner or operator sends `{"type":"subscribe","bookingId":"..."}` to receive them.
- Booking confirmations are pushed to the renter and owner.

## Tests
In `backend/booking-service`: load `test/schema.sql` into an empty MySQL 8 database, set `DB_*`, start Redis, then `npm run build && npm test`.
E2E tests are in `backend/e2e-tests` and need the running stack.
