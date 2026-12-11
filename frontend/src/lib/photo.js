// Member photos: the same rules as the API (backend middleware/upload.js, kind 'image').
const PHOTO_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
export const PHOTO_MAX_MB = 8;
export const PHOTO_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
/** → what is wrong with the chosen photo, or null */
export function photoProblem(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!PHOTO_TYPES.includes(ext)) return 'Choose a JPG, PNG or WebP image.';
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `This photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one under ${PHOTO_MAX_MB} MB.`;
  return null;
}
