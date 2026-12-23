export type Library = {
  readonly name: string;
  readonly version: string;
  /** How its licence is called, such as "MIT OR Apache-2.0". */
  readonly license: string;
  /** Its licence files, word for word. */
  readonly texts: readonly string[];
};

const RULE = '='.repeat(72);

function label({ name, version, license }: Library): string {
  return `${name} ${version} (${license})`;
}

/** Every library in the program with its licence. Libraries that share a text share one copy. */
export function licenseNotices(libraries: readonly Library[]): string {
  const users = new Map<string, readonly string[]>();
  for (const library of libraries) {
    for (const text of library.texts.map((words) => words.trim())) {
      users.set(text, [...(users.get(text) ?? []), label(library)]);
    }
  }
  const sections = [...users].map(
    ([text, names]) => `${RULE}\n${names.join('\n')}\n${RULE}\n\n${text}\n`,
  );
  const intro = 'Musica for desktop is built with these libraries.\n';
  return [intro, `${libraries.map(label).join('\n')}\n`, ...sections].join('\n');
}
