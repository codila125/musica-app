const ASSISTANTS = '(github )?(claude|copilot|chatgpt|gpt-?\\d|gemini|cursor|codex|an? (ai|llm))';

// AGENTS.md: commits and pull requests credit people, not tools.
const ATTRIBUTION_RULES: readonly { readonly pattern: RegExp; readonly description: string }[] = [
  { pattern: /^Co-Authored-By:/im, description: 'a Co-Authored-By trailer' },
  { pattern: /^Claude-Session:/im, description: 'a Claude-Session trailer' },
  {
    pattern: new RegExp(`\\bgenerated (with|by) \\[?${ASSISTANTS}`, 'i'),
    description: 'a "generated with" credit',
  },
  {
    pattern: /noreply@anthropic\.com|\bclaude\.(ai|com)\b|\bchatgpt\.com\b|\bcursor\.(com|sh)\b/i,
    description: 'an assistant email or link',
  },
  {
    pattern: new RegExp(
      `\\b(written|authored|created|made|assisted|built) (with|by|using) ${ASSISTANTS}\\b`,
      'i',
    ),
    description: 'a credit to an AI assistant',
  },
  { pattern: /🤖/u, description: 'the 🤖 attribution emoji' },
];

/** Describes every AI attribution in a commit message or pull request text. */
export function findAiAttribution(text: string): readonly string[] {
  return ATTRIBUTION_RULES.filter(({ pattern }) => pattern.test(text)).map(
    ({ description }) => description,
  );
}
