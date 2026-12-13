import { Router } from "express";
import { login, register, getProfile } from "../controllers/userController.js";
import { protect } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { validateLogin, validateRegister } from "../validators/userValidator.js";

const router = Router();

router.post("/register", authRateLimiter, validateRequest(validateRegister), register);
router.post("/login", authRateLimiter, validateRequest(validateLogin), login);
router.get("/me", protect, getProfile);

export default router;
