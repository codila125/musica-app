import { afterEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

const documents = new Map<string, string>();
let moveError: Error | null = null;

class MockFile {
  readonly name: string;

  constructor(_directory: unknown, name: string) {
    this.name = name;
  }

  get exists(): boolean {
    return documents.has(this.name);
  }

  create(): void {
    documents.set(this.name, '');
  }

  textSync(): string {
    return documents.get(this.name) ?? '';
  }

  writeSync(value: string): void {
    documents.set(this.name, value);
  }

  moveSync(destination: MockFile): void {
    if (moveError !== null) throw moveError;
    documents.set(destination.name, this.textSync());
    documents.delete(this.name);
  }
}

await mockModuleForFile('expo-file-system', () => ({ File: MockFile, Paths: { document: {} } }));

const { readDocumentText, writeDocumentText } = await import('./document-files');

afterEach(() => {
  documents.clear();
  moveError = null;
});

describe('document files', () => {
  it('returns null when the document does not exist', () => {
    // Given no saved document

    // When the document is read
    const content = readDocumentText('collections.json');

    // Then there is no content
    expect(content).toBeNull();
  });

  it('reads the text of an existing document', () => {
    // Given a saved document
    documents.set('collections.json', '{"favorites":["track-1"]}');

    // When the document is read
    const content = readDocumentText('collections.json');

    // Then its text is returned
    expect(content).toBe('{"favorites":["track-1"]}');
  });

  it('has the new text as soon as it is written', () => {
    // Given a saved document
    documents.set('collections.json', 'old');

    // When new content is written
    writeDocumentText('collections.json', 'new');

    // Then a read right after returns it, and nothing else is left behind
    expect(readDocumentText('collections.json')).toBe('new');
    expect(documents.size).toBe(1);
  });

  it('keeps the document when writing is interrupted', () => {
    // Given a saved document and a write that cannot finish
    documents.set('collections.json', 'old');
    moveError = new Error('interrupted');

    // When new content is written
    const write = (): void => writeDocumentText('collections.json', 'new');

    // Then the text before it is still there
    expect(write).toThrow('interrupted');
    expect(readDocumentText('collections.json')).toBe('old');
  });
});
