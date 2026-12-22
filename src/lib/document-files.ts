import { File, Paths } from 'expo-file-system';

function documentFile(fileName: string): File {
  return new File(Paths.document, fileName);
}

/** Reads a document from app-private storage, or null when it does not exist yet. */
export function readDocumentText(fileName: string): string | null {
  const file = documentFile(fileName);
  return file.exists ? file.textSync() : null;
}

/** Replaces a document in app-private storage, creating it when it is missing. */
export function writeDocumentText(fileName: string, content: string): void {
  const file = documentFile(fileName);
  if (!file.exists) file.create({ intermediates: true });
  file.write(content);
}
