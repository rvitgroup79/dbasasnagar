// Forms seeder — puts the official court forms (src/config/forms.js, PDFs in frontend/public/forms/)
// on the Forms (PDF) page.
//   npm run db:seed:forms
// Removes the old demo forms (all pointing to /forms/sample-form.pdf), adds the official forms that are
// missing and updates their name and category. Forms uploaded in Admin → Forms are kept.
// Safe to run again at any time (also run by `npm run db:seed:admin`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { OFFICIAL_FORMS } from '../src/config/forms.js';
import { syncFormCategories } from '../src/services/formCategories.js';

const PUBLIC_FORMS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/public/forms');

export async function seedForms(db = prisma) {
  await syncFormCategories(db);
  const categoryIds = new Map((await db.formCategory.findMany({ select: { id: true, name: true } })).map((c) => [c.name, c.id]));
  const demo = await db.form.deleteMany({ where: { fileUrl: '/forms/sample-form.pdf' } });
  let added = 0;
  let updated = 0;
  for (const f of OFFICIAL_FORMS) {
    const categoryId = categoryIds.get(f.category);
    if (!categoryId) throw new Error(`Form "${f.name}": category "${f.category}" is not in the FormCategory table (add it to src/config/formCategories.js).`);
    const fileUrl = `/forms/${f.file}`;
    const file = path.join(PUBLIC_FORMS, f.file);
    const sizeBytes = fs.existsSync(file) ? fs.statSync(file).size : null;
    const data = { name: f.name, categoryId, fileUrl, sizeBytes, pages: f.pages };
    const old = await db.form.findFirst({ where: { fileUrl } });
    if (old) { await db.form.update({ where: { id: old.id }, data }); updated += 1; } else { await db.form.create({ data }); added += 1; }
  }
  console.log(`\n✓ Forms: ${OFFICIAL_FORMS.length} official court forms (${added} added, ${updated} updated)${demo.count ? `, ${demo.count} demo forms removed` : ''}`);
  return { added, updated, removed: demo.count };
}

// Run directly: `npm run db:seed:forms` (not when imported by seed-admin.js / seed.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedForms()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
