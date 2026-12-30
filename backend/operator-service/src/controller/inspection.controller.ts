import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/authenticate";
import { uploadInspectionImages } from "../services/inspection.service";

export const uploadStartImages = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { bookingId } = req.body;
    const files = req.files as Express.Multer.File[];

    if (!bookingId) { res.status(400).json({ error: "bookingId is required" }); return; }
    if (!files?.length) { res.status(400).json({ error: "No images uploaded" }); return; }

    const urls = await uploadInspectionImages(bookingId, req.user!.userId, files, "start");
    res.status(200).json({ message: "Start inspection images uploaded", images: urls });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
};

export const uploadEndImages = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { bookingId } = req.body;
    const files = req.files as Express.Multer.File[];

    if (!bookingId) { res.status(400).json({ error: "bookingId is required" }); return; }
    if (!files?.length) { res.status(400).json({ error: "No images uploaded" }); return; }

    const urls = await uploadInspectionImages(bookingId, req.user!.userId, files, "end");
    res.status(200).json({ message: "End inspection images uploaded", images: urls });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
};