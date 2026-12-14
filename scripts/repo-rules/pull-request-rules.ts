import { findAiAttribution } from './ai-attribution';

// Mirrors .github/pull_request_template.md.
const REQUIRED_SECTIONS = ['Summary', 'Evidence', 'Merge Danger'] as const;
const TEMPLATE_COMMENT = /<!--[\s\S]*?-->/;
const DOOR_PATTERN = /^(one|two)-way\b/i;

type PullRequest = {
  readonly title: string;
  readonly body: string;
  /** Dependabot and release-please write their own descriptions. */
  readonly isBot?: boolean;
};

function sectionContent(body: string, heading: string): string | undefined {
  const sections = body.split(/^## /m);
  const section = sections.find((part) => part.startsWith(`${heading}\n`));
  // Only checks for text outside the placeholders; nothing here is rendered as HTML.
  return section?.slice(heading.length).split(TEMPLATE_COMMENT).join('').trim();
}

/** The text after a `**Label:**` on its own line, or '' when it is blank or absent. */
function fieldValue(content: string, label: string): string {
  return new RegExp(`\\*\\*${label}:\\*\\*[ \\t]*(.*)`).exec(content)?.[1]?.trim() ?? '';
}

function findFieldViolations(body: string): readonly string[] {
  // Fields are checked only in sections that exist and are filled in, so each problem is reported once.
  const evidence = sectionContent(body, 'Evidence');
  const mergeDanger = sectionContent(body, 'Merge Danger');
  const evidenceViolations = evidence
    ? ['Before', 'After']
        .filter((label) => fieldValue(evidence, label) === '')
        .map((label) => `fill in "**${label}:**" under ## Evidence`)
    : [];
  if (!mergeDanger) return evidenceViolations;
  const doorViolations = DOOR_PATTERN.test(fieldValue(mergeDanger, 'Door'))
    ? []
    : ['"**Door:**" under ## Merge Danger must be one-way or two-way'];
  const blastRadiusViolations =
    fieldValue(mergeDanger, 'Blast Radius') === ''
      ? ['fill in "**Blast Radius:**" under ## Merge Danger']
      : [];
  return [...evidenceViolations, ...doorViolations, ...blastRadiusViolations];
}

function findTemplateViolations(body: string): readonly string[] {
  const sectionViolations = REQUIRED_SECTIONS.flatMap((heading) => {
    const content = sectionContent(body, heading);
    if (content === undefined) return [`the "## ${heading}" section is missing`];
    return content === '' ? [`the "## ${heading}" section is empty`] : [];
  });
  return [...sectionViolations, ...findFieldViolations(body)];
}

/** Lists every way a pull request breaks the description template or credits an AI tool. */
export function findPullRequestViolations(pullRequest: PullRequest): readonly string[] {
  const templateViolations = pullRequest.isBot ? [] : findTemplateViolations(pullRequest.body);
  const attributionViolations = findAiAttribution(`${pullRequest.title}\n${pullRequest.body}`).map(
    (attribution) => `remove ${attribution}`,
  );
  return [...templateViolations, ...attributionViolations];
}
