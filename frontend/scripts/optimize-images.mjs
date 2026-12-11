import sharp from 'sharp';
// Re-generates the optimised .webp crops in public/images from the originals in image-sources/.
// Run: node scripts/optimize-images.mjs
const R = 'image-sources/', O = 'public/images/';
const jobs = [
  ['events/lok-adalat.jpg', 'gallery/lok-adalat', null, [1200]],
  ['events/law-day.jpg', 'gallery/law-day', null, [1200]],
  ['events/lohri.jpg', 'gallery/lohri', null, [1200]],
  ['events/lohri-2.jpg', 'gallery/lohri-2', null, [1200]],
  ['events/blood-donation.jpg', 'gallery/blood-donation', null, [1200]],
  ['events/blood-donation-2.jpg', 'gallery/blood-donation-2', null, [1200]],
  ['events/tree-plantation.jpg', 'gallery/tree-plantation', { left: 470, top: 110, width: 530, height: 557 }, [1200]],
  ['events/flag-hoisting.jpg', 'gallery/flag-hoisting', null, [1200]],
  // Office bearers: one sheet of six photos with names (president.jpg is the President's earlier photo).
  ['office-bearers.png', 'president', { left: 99, top: 21, width: 363, height: 424 }, [600]],
  ['office-bearers.png', 'office-bearers/punia', { left: 584, top: 21, width: 363, height: 424 }, [600]],
  ['office-bearers.png', 'office-bearers/harpreet-singh', { left: 1086, top: 21, width: 363, height: 424 }, [600]],
  ['office-bearers.png', 'office-bearers/rohit-kumar-sharma', { left: 96, top: 530, width: 356, height: 415 }, [600]],
  ['office-bearers.png', 'office-bearers/navneet-singh-gill', { left: 585, top: 530, width: 356, height: 415 }, [600]],
  ['office-bearers.png', 'office-bearers/simran-kaur-brar', { left: 1090, top: 530, width: 356, height: 415 }, [600]],
  // Executive members: one sheet of ten photos with names.
  ['executive-committee.jpg', 'executive-committee/harjit-singh-mann', { left: 49, top: 196, width: 216, height: 270 }, [480]],
  ['executive-committee.jpg', 'executive-committee/priya-bansal', { left: 359, top: 196, width: 216, height: 270 }, [480]],
  ['executive-committee.jpg', 'executive-committee/kuldeep-singh-virk', { left: 664, top: 196, width: 216, height: 270 }, [480]],
  ['executive-committee.jpg', 'executive-committee/sanjeev-garg', { left: 972, top: 196, width: 216, height: 270 }, [480]],
  ['executive-committee.jpg', 'executive-committee/jasleen-kaur-sekhon', { left: 1271, top: 196, width: 216, height: 270 }, [480]],
  ['executive-committee.jpg', 'executive-committee/vivek-chopra', { left: 55, top: 581, width: 214, height: 267 }, [480]],
  ['executive-committee.jpg', 'executive-committee/paramjit-singh-bajwa', { left: 362, top: 581, width: 214, height: 267 }, [480]],
  ['executive-committee.jpg', 'executive-committee/anjali-mittal', { left: 666, top: 581, width: 214, height: 267 }, [480]],
  ['executive-committee.jpg', 'executive-committee/lakhwinder-singh-cheema', { left: 967, top: 581, width: 214, height: 267 }, [480]],
  ['executive-committee.jpg', 'executive-committee/nitin-saini', { left: 1274, top: 581, width: 214, height: 267 }, [480]],
  ['m5917.jpg', 'courts-complex-hero', null, [1920, 1100]],
  ['m6089.jpg', 'courts-complex-front', { left: 0, top: 250, width: 1920, height: 820 }, [1600, 900]],
  ['m6090.jpg', 'courts-complex-side', { left: 250, top: 280, width: 1600, height: 620 }, [1600, 900]],
  ['m5917.jpg', 'courts-entrance', { left: 860, top: 380, width: 660, height: 440 }, [660]],
  ['m5917.jpg', 'jaali-facade', { left: 120, top: 360, width: 620, height: 460 }, [620]],
  ['hcplaza.jpg', 'high-court-chandigarh', { left: 0, top: 380, width: 1920, height: 620 }, [1600, 900]],
];
for (const [src, name, crop, widths] of jobs) {
  for (const w of widths) {
    let img = sharp(R + src);
    if (crop) img = img.extract(crop);
    const out = `${O}${name}${widths.length > 1 && w !== widths[0] ? '-' + w : ''}.webp`;
    await img.resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toFile(out);
    console.log(out);
  }
}
