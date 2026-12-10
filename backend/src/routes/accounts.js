// e-Diary → Income & Expenses: members see the Association's accounts, view only. The same entries, filters and
// totals as Admin → Income & Expenses (routes/admin/accounts.js); adding, changing, uploading and exporting
// exist only there.
import { Router } from 'express';
import { can } from '../config/permissions.js';
import { HttpError } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import { listEntries, listHeads, yearSummary } from './admin/accounts.js';

const router = Router();

// Bar members (with an enrolment no.). A Bar office login without one needs the office's own permission.
router.use(requireAuth, (req, _res, next) => {
  if (!req.user.enrolmentNo && !can(req.user.role, 'accounts.view')) throw new HttpError(403, 'Only Bar members can see the accounts.');
  next();
});

router.get('/', listEntries);
router.get('/summary', yearSummary);
router.get('/heads', listHeads);

export default router;
