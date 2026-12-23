import { File, Paths } from 'expo-file-system';

function documentFile(fileName: string): File {
  return new File(Paths.document, fileName);
}

/** Reads a document from app-private storage, or null when it does not exist yet. */
export function readDocumentText(fileName: string): string | null {
  const file = documentFile(fileName);
  return file.exists ? file.textSync() : null;
}

/**
 * Replaces a document in app-private storage. The whole text is written beside it first, so an
 * interrupted write leaves the document as it was, and a read right after sees the new text.
 */
export function writeDocumentText(fileName: string, content: string): void {
  const draft = documentFile(`${fileName}.new`);
  if (!draft.exists) draft.create({ intermediates: true });
  draft.writeSync(content);
  draft.moveSync(documentFile(fileName), { overwrite: true });
}
