import { Router } from "express";
import { authenticate }    from "../middleware/authenticate";
import { requireOperator } from "../middleware/requireoperator";
import { upload }          from "../middleware/uploadmiddleware";
import { uploadStartImages, uploadEndImages } from "../controller/inspection.controller";

const router = Router();

router.post("/start-upload", authenticate, requireOperator, upload.array("images"), uploadStartImages);
router.post("/end-upload",   authenticate, requireOperator, upload.array("images"), uploadEndImages);

export default router;