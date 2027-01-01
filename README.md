RideX — Vehicle rental platform

RideX lets owners list vehicles, renters reserve them, and operators document their condition at pickup and return. During a rental, authorized users can follow the vehicle live and receive distance alerts. **Payment is simulated.**

## Architecture

Nine TypeScript services handle the rental lifecycle. The API Gateway routes HTTP requests and WebSocket connections. User manages authentication, Inventory manages listings, and Search finds vehicles by location and filters. Booking coordinates reservations. Operator, Location, Analytics and Notification react to rental events.

```mermaid
flowchart TD
    Client[Renter, owner or operator] -->|HTTP and WebSocket| G[API Gateway]
    G --> User
    G --> Search
    G --> Inventory
    G --> Booking
    G --> Operator
    G <-->|Live GPS| Location
    G --> Analytics
    Booking --> BC([booking.confirmed])
    BC --> Inventory
    BC --> Operator
    BC --> Location
    BC --> Analytics
    BC --> Notification
    Location --> GPS([location.raw]) --> Analytics
    Analytics --> Alert([alert.distance]) --> Notification
    Notification -->|Email| Recipients[Renter and operator]
    classDef topic fill:#ffedd5,stroke:#c2410c,color:#7c2d12
    class BC,GPS,Alert topic
```

The orange nodes represent Kafka topics. Each subscribing service uses a separate consumer group, so it can process events at its own pace.

## How a booking works

Suppose two renters request the same car from 10 AM to 2 PM. The rental lasts four hours, but the temporary checkout hold lasts **15 minutes**.

1. **Acquire the hold.** Booking divides the rental period into time slots. Redis `SET` with `NX` and `EX 900` claims each slot under the booking ID. If a slot is unavailable, Booking releases the slots it acquired for that request.
2. **Check for overlaps.** Within a MySQL transaction, Booking locks the vehicle row using `SELECT ... FOR UPDATE`. It checks for overlapping confirmed bookings and unexpired holds before inserting a `LOCKED` record.
3. **Confirm or expire.** The simulated payment endpoint verifies ownership and expiration before changing the status to `CONFIRMED`. An expiration worker marks abandoned holds `EXPIRED`. Renters can also cancel a hold.
4. **Notify other services.** Booking commits the confirmation, publishes `booking.confirmed` with retries, then releases the temporary locks. The confirmed MySQL record continues to block overlapping reservations.

## What happens after confirmation?

Five services consume the same event independently. They can finish in any order.

| Consumer | Action |
| --- | --- |
| Inventory | Sets the vehicle's booking status to `BOOKED`. |
| Operator | Creates an inspection record. Operators later upload pickup and return photos to MinIO. |
| Location | Caches the booking window and participant IDs in Redis and pushes confirmation to the renter and owner. |
| Analytics | Initializes a tracking record with zero distance and unsent alert flags. |
| Notification | Looks up the renter's email and sends confirmation emails to the renter and operator. |

These updates are **eventually consistent**. For example, the booking can be confirmed before the email arrives. The MySQL commit and Kafka publication are separate operations. If publishing fails after all retries, the booking can remain confirmed without consumers receiving the event.

## Live GPS and distance analytics

**Location answers “Where is the vehicle now?”** It authenticates the sender, validates coordinates and checks the booking window. It stores the latest position in Redis and uses Redis Pub/Sub to reach authorized WebSocket subscribers across service instances. It also publishes GPS points to Kafka on `location.raw`.

**Analytics answers “How far has it travelled?”** The first GPS point establishes a starting position. For each subsequent accepted point, Analytics uses the Haversine formula to estimate the distance from the previous position. It skips stale readings, small GPS fluctuations and implausible jumps. Redis holds the running state, and MySQL stores the latest coordinates, cumulative distance and alert flags.

With the default **20 km** limit, Analytics publishes an `alert.distance` warning at **18 km** and a limit alert at **20 km**. Notification emails the renter and operator. Separate flags track which thresholds have already triggered alerts.

## Data storage

| MySQL database | Tables and access |
| --- | --- |
| `rental_auth` | User manages accounts, tokens and OTPs. Notification reads recipient details from `users`. |
| `rental_inventory` | Inventory, Search and Booking share `cities`, `vehicles` and `bookings`. Search reads listings. Booking can lock a vehicle and check reservations in one transaction. |
| `operator_svc` | Operator stores inspection metadata and upload status in `vehicle_inspections`. |
| `vehicle_tracking` | Analytics persists trip progress in `booking_tracking`. |

## Local setup

See the [local Kubernetes setup guide](backend/vehicle-infra/README.md).

## WebSocket
Connect to `/api/location/ws` through the gateway with `Authorization: Bearer <token>` (browsers: subprotocols `["bearer", token]`).
- Renter or operator sends location updates.
- Owner or operator sends `{"type":"subscribe","bookingId":"..."}` to receive them.
- Booking confirmations are pushed to the renter and owner.

## Tests
In `backend/booking-service`: load `test/schema.sql` into an empty MySQL 8 database, set `DB_*`, start Redis, then `npm run build && npm test`.
E2E tests are in `backend/e2e-tests` and need the running stack.
