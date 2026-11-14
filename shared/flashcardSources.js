export const MAX_FLASHCARD_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_FLASHCARD_DIRECT_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_FLASHCARD_DIRECT_REQUEST_BYTES = 4.25 * 1024 * 1024;
export const MAX_FLASHCARD_SOURCE_SIZE_MB = 15;

export const FLASHCARD_SOURCE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'tif',
  'tiff',
];

export const FLASHCARD_SOURCE_ACCEPT = FLASHCARD_SOURCE_EXTENSIONS
  .map((extension) => `.${extension}`)
  .join(',');

export function isSupportedFlashcardSource(filename) {
  const extension = String(filename || '').split('.').pop().toLowerCase();
  return FLASHCARD_SOURCE_EXTENSIONS.includes(extension);
}
