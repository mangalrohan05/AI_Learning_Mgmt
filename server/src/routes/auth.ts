import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { guestSessionRateLimiter } from '../middleware/rateLimit';
import { authController } from '../controllers/authController';

const router = Router();

// POST /api/auth/guest - Mint a signed localStorage guest session token (rate-limited)
router.post('/guest', guestSessionRateLimiter, authController.createGuestSession);

// GET /api/auth/me - returns current user profile (Clerk or signed Guest)
router.get('/me', requireAuth, authController.getMe);

export default router;
