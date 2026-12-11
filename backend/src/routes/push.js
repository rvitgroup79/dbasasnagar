// Push notifications for the signed-in person, on the browser they are using (frontend lib/push.js).
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parse, zBool } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import { firebaseReady } from '../services/firebase.js';
import { removeDevice, saveDevice } from '../services/push.js';

const router = Router();
router.use(requireAuth);

const zToken = z.string().min(50).max(4096).regex(/^[\w:.-]+$/); // the device token Firebase gave this browser

router.post('/', async (req, res) => {
  if (!firebaseReady()) throw new HttpError(503, 'Notifications are not set up on the server yet.');
  const { token, welcome } = parse(z.object({ token: zToken, welcome: zBool.optional() }), req.body);
  await saveDevice(req.user.id, token, { welcome });
  res.status(201).json({ ok: true });
});

/** Turned off, or signed out on this browser. */
router.post('/off', async (req, res) => {
  const { token } = parse(z.object({ token: zToken }), req.body);
  await removeDevice(req.user.id, token);
  res.json({ ok: true });
});

export default router;
