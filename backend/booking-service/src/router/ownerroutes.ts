import { Router } from "express";
import { authenticate, requireOwner } from "../middleware/authenticate";
import { getOwnerUpcomingBookings } from "../controller/booking.controller";

const router = Router();

router.get("/bookings/upcoming", authenticate, requireOwner, getOwnerUpcomingBookings);

export default router;