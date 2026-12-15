import { afterEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let savedText: string | null = null;
let createCount = 0;

class MockFile {
  get exists(): boolean {
    return savedText !== null;
  }

  create(): void {
    createCount += 1;
    savedText = '';
  }

  textSync(): string {
    return savedText ?? '';
  }

  write(value: string): void {
    savedText = value;
  }
}

await mockModuleForFile('expo-file-system', () => ({ File: MockFile, Paths: { document: {} } }));

const { readDocumentText, writeDocumentText } = await import('./document-files');

afterEach(() => {
  savedText = null;
  createCount = 0;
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
    savedText = '{"favorites":["track-1"]}';

    // When the document is read
    const content = readDocumentText('collections.json');

    // Then its text is returned
    expect(content).toBe('{"favorites":["track-1"]}');
  });

  it('creates a missing document before writing it', () => {
    // Given no saved document

    // When content is written
    writeDocumentText('collections.json', '{"favorites":[]}');

    // Then the document is created and holds the content
    expect(createCount).toBe(1);
    expect(savedText).toBe('{"favorites":[]}');
  });

  it('overwrites an existing document without recreating it', () => {
    // Given a saved document
    savedText = 'old';

    // When new content is written
    writeDocumentText('collections.json', 'new');

    // Then the existing document holds the new content
    expect(createCount).toBe(0);
    expect(savedText).toBe('new');
  });
});
