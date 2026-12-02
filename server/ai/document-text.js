import { createRequire } from 'node:module';
import { MAX_EXTRACTED_DOCUMENT_CHARS } from '../../shared/contentLimits.js';

const require = createRequire(import.meta.url);
const OFFICE_PARSER_TYPES = new Set(['docx', 'pptx', 'pdf']);

export class NoExtractableTextError extends Error {
  constructor() {
    super('V dokumentu ni bilo mogoče najti besedila. Predstavitve ali dokumenti, ki vsebujejo samo slike (na primer skenirani dokumenti), niso podprti. Naloži slike posamezno.');
    this.name = 'NoExtractableTextError';
  }
}

export async function extractDocumentText({ buffer, filename }) {
  const extension = String(filename || '').split('.').pop().toLowerCase();
  let text;

  if (extension === 'doc') {
    const WordExtractor = require('word-extractor');
    const document = await new WordExtractor().extract(buffer);
    text = document.getBody();
  } else if (extension === 'ppt') {
    const PowerPoint = require('ppt-to-text');
    text = PowerPoint.extractText(buffer);
  } else if (OFFICE_PARSER_TYPES.has(extension)) {
    const { OfficeParser } = await import('officeparser');
    const parsed = await OfficeParser.parseOffice(buffer, {
      fileType: extension,
      ignoreNotes: false,
    });
    text = (await parsed.to('text')).value;
  } else {
    throw new Error('Ta vrsta dokumenta ni podprta.');
  }

  const normalized = String(text || '').trim();
  if (!normalized) {
    throw new NoExtractableTextError();
  }

  if (normalized.length <= MAX_EXTRACTED_DOCUMENT_CHARS) return normalized;
  return `${normalized.slice(0, MAX_EXTRACTED_DOCUMENT_CHARS)}\n\n[Besedilo je zaradi omejitve skrajšano.]`;
}
