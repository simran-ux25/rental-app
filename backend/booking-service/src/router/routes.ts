import { Request, Response, Router } from "express";
import { authenticate, requireOwner } from "../middleware/authenticate";
import {
  createBookingController,
  cancelBookingController,
  getOwnerUpcomingBookings
} from "../controller/booking.controller";
import { payController } from "../controller/payment.controller";

const router = Router();

router.get("/payments/pay",authenticate, payController);
router.post("/create-booking",authenticate, createBookingController);
router.post("/:id/cancel",authenticate, cancelBookingController);


export default router;
