import { createHash, randomUUID } from 'node:crypto';
import { del, get } from '@vercel/blob';
import { ApiError } from '../accounts/users.js';
import {
  isSupportedFlashcardSource,
  MAX_FLASHCARD_SOURCE_BYTES,
  MAX_FLASHCARD_SOURCE_SIZE_MB,
} from '../../shared/flashcardSources.js';

const FLASHCARD_SOURCE_PREFIX = 'flashcard-sources';
const FLASHCARD_SOURCE_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/octet-stream',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/tiff',
];

function userPathSegment(userId) {
  return createHash('sha256').update(String(userId)).digest('hex');
}

export function createFlashcardSourcePath(userId, filename) {
  const extension = String(filename || '').split('.').pop().toLowerCase();
  if (!isSupportedFlashcardSource(filename)) {
    throw new ApiError(400, 'Ta vrsta datoteke ni podprta.');
  }
  return `${FLASHCARD_SOURCE_PREFIX}/${userPathSegment(userId)}/${randomUUID()}.${extension}`;
}

export function isOwnedFlashcardSourcePath(pathname, userId) {
  if (typeof pathname !== 'string') return false;
  const prefix = `${FLASHCARD_SOURCE_PREFIX}/${userPathSegment(userId)}/`;
  const filename = pathname.slice(prefix.length);
  return (
    pathname.startsWith(prefix) &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.[a-z0-9]+$/i.test(filename) &&
    isSupportedFlashcardSource(filename)
  );
}

export async function getFlashcardSource(pathname, userId) {
  if (!isOwnedFlashcardSourcePath(pathname, userId)) {
    throw new ApiError(400, 'Datoteke ni mogoče uporabiti. Naloži jo znova.');
  }

  const blob = await get(pathname, { access: 'private' });
  if (!blob || blob.statusCode !== 200) {
    throw new ApiError(410, 'Naložena datoteka ni več na voljo. Naloži jo znova.');
  }
  if (blob.blob.size > MAX_FLASHCARD_SOURCE_BYTES) {
    throw new ApiError(
      413,
      `Datoteka je prevelika. Največja dovoljena velikost je ${MAX_FLASHCARD_SOURCE_SIZE_MB} MB.`
    );
  }

  const buffer = Buffer.from(await new Response(blob.stream).arrayBuffer());
  if (buffer.byteLength !== blob.blob.size || buffer.byteLength > MAX_FLASHCARD_SOURCE_BYTES) {
    throw new ApiError(400, 'Naložene datoteke ni bilo mogoče prebrati.');
  }

  return {
    buffer,
    filename: pathname.slice(pathname.lastIndexOf('/') + 1),
    mimeType: blob.blob.contentType,
  };
}

export async function deleteFlashcardSource(pathname) {
  await del(pathname);
}

export function flashcardSourceUploadConstraints() {
  return {
    allowedContentTypes: FLASHCARD_SOURCE_MIME_TYPES,
    maximumSizeInBytes: MAX_FLASHCARD_SOURCE_BYTES,
    validUntil: Date.now() + 10 * 60 * 1000,
    ttlDays: 1,
  };
}
