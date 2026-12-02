// e-Directory (public). Approved advocates who have not opted out.
// Visitors see masked phones; signed-in members see full contact details and
// Provisional/Regular. Membership type is never sent to the public.
import { Router } from 'express';
import { ilike, notFound, paging } from '../lib/http.js';
import { directoryMember } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';

const router = Router();

const baseWhere = { status: 'APPROVED', role: { not: 'OFFICE_STAFF' }, showInDirectory: true };

router.get('/', async (req, res) => {
  const { q, area, letter, blood, sort } = req.query;
  const where = { ...baseWhere };
  const and = [];
  const term = typeof q === 'string' ? q.trim().replace(/^Adv\.?\s*/i, '') : '';
  if (term) {
    const or = [{ name: ilike(term) }, { enrolmentNo: ilike(term) }, { chamber: ilike(term) }, { focus: ilike(term) }, { address: ilike(term) }, { residence: ilike(term) }];
    // Email / mobile search only for signed-in members (visitors never see them).
    if (req.user) {
      or.push({ email: ilike(term) });
      const digits = term.replace(/\D/g, '');
      if (digits.length >= 4) or.push({ mobile: { contains: digits } });
    }
    and.push({ OR: or });
  }
  if (area) and.push({ practiceArea: area });
  if (blood) and.push({ bloodGroup: blood });
  if (letter && /^[A-Z]$/i.test(letter)) and.push({ name: { startsWith: letter, mode: 'insensitive' } });
  if (and.length) where.AND = and;

  const orderBy = sort === 'senior' ? [{ enrolmentYear: 'asc' }, { name: 'asc' }] : sort === 'junior' ? [{ enrolmentYear: 'desc' }, { name: 'asc' }] : { name: 'asc' };
  const { skip, take, wrap } = paging(req.query, { defaultSize: 24 });
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy, skip, take }),
    prisma.user.count({ where }),
  ]);
  const signedIn = Boolean(req.user);
  res.json(wrap(rows.map((u) => directoryMember(u, { signedIn })), total));
});

/** Filter options: practice areas and blood groups in use, with counts. */
router.get('/filters', async (_req, res) => {
  const [areas, blood, total, names] = await Promise.all([
    prisma.user.groupBy({ by: ['practiceArea'], where: { ...baseWhere, practiceArea: { not: null } }, _count: true, orderBy: { practiceArea: 'asc' } }),
    prisma.user.groupBy({ by: ['bloodGroup'], where: { ...baseWhere, bloodGroup: { not: null } }, _count: true, orderBy: { bloodGroup: 'asc' } }),
    prisma.user.count({ where: baseWhere }),
    prisma.user.findMany({ where: baseWhere, select: { name: true } }),
  ]);
  res.json({
    total,
    // Initial letters that have at least one member (for the A–Z bar).
    letters: [...new Set(names.map((n) => n.name?.trim()[0]?.toUpperCase()).filter(Boolean))].sort(),
    areas: areas.map((a) => ({ name: a.practiceArea, count: a._count })),
    bloodGroups: blood.map((b) => ({ name: b.bloodGroup, count: b._count })),
  });
});

router.get('/:id', async (req, res) => {
  const u = await prisma.user.findFirst({ where: { ...baseWhere, id: req.params.id } });
  if (!u) throw notFound('Member');
  res.json(directoryMember(u, { signedIn: Boolean(req.user) }));
});

export default router;
