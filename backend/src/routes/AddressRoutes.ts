import { Router } from "express";
import { AddressController } from "../controllers/AddressController";
import { AddressModel } from "../models/AddressModel";
import { authenticate } from "../middlewares/auth";

const router = Router();
const addressController = new AddressController(new AddressModel());

router.get("/", addressController.findAll);
router.post("/", authenticate, addressController.create);

export default router;
