//vehicle.routes,ts
import { Router } from "express";
import { addVehicle, deleteVehicle, updateVehicle, getVehicleById,getMyVehicles} from "../controller/vehicle.controller";
import { requireAuth, requireOwner } from "../middleware/auth.middleware";

const router = Router();

// CREATE
router.post("/", requireAuth, requireOwner, addVehicle);

// GET MY VEHICLES (put before :id)
router.get("/my", requireAuth, requireOwner, getMyVehicles);

// GET BY ID
router.get("/:vehicleId", requireAuth, getVehicleById);

// UPDATE
router.patch("/:vehicleId", requireAuth, requireOwner, updateVehicle);

// DELETE
router.delete("/:vehicleId", requireAuth, requireOwner, deleteVehicle);

export default router;