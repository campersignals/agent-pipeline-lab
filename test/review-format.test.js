const {
  FINDINGS_SCHEMA,
  severityEmoji,
  truncateDiff,
  parseReviewResponse,
  hasBlockingFindings,
  renderComment,
} = require('../src/review-format');

function makeResult(overrides = {}) {
  return { summary: 'Alles gut.', verdict: 'pass', findings: [], ...overrides };
}

function makeFinding(overrides = {}) {
  return {
    severity: 'low',
    title: 'Kleinigkeit',
    file: 'src/app.js',
    description: 'Beschreibung',
    recommendation: 'Empfehlung',
    ...overrides,
  };
}

describe('review-format', () => {
  describe('severityEmoji', () => {
    test('maps every known severity to a distinct emoji', () => {
      const emojis = ['low', 'medium', 'high', 'critical'].map(severityEmoji);
      expect(new Set(emojis).size).toBe(4);
    });

    test('falls back to the low emoji for unknown values', () => {
      expect(severityEmoji('unbekannt')).toBe(severityEmoji('low'));
    });
  });

  describe('truncateDiff', () => {
    test('returns short diffs unchanged', () => {
      const { diff, truncated } = truncateDiff('kurzer diff');
      expect(diff).toBe('kurzer diff');
      expect(truncated).toBe(false);
    });

    test('truncates long diffs at the last complete line', () => {
      const input = 'zeile-eins\nzeile-zwei\nzeile-drei';
      const { diff, truncated } = truncateDiff(input, 15);
      expect(truncated).toBe(true);
      expect(diff).toContain('zeile-eins');
      expect(diff).not.toContain('zeile-zwei');
      expect(diff).toContain('Diff gekürzt');
    });

    test('hard-cuts when there is no newline before the limit', () => {
      const { diff, truncated } = truncateDiff('x'.repeat(100), 10);
      expect(truncated).toBe(true);
      expect(diff.startsWith('x'.repeat(10))).toBe(true);
    });
  });

  describe('parseReviewResponse', () => {
    test('extracts the JSON result from the first text block', () => {
      const result = makeResult({ findings: [makeFinding()] });
      const parsed = parseReviewResponse({
        content: [{ type: 'thinking', thinking: '...' }, { type: 'text', text: JSON.stringify(result) }],
      });
      expect(parsed.ok).toBe(true);
      expect(parsed.result.findings).toHaveLength(1);
    });

    test('fails gracefully when no text block exists', () => {
      const parsed = parseReviewResponse({ content: [{ type: 'thinking', thinking: '...' }] });
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toMatch(/Text-Block/);
    });

    test('fails gracefully on missing content', () => {
      expect(parseReviewResponse({}).ok).toBe(false);
    });

    test('fails gracefully on invalid JSON', () => {
      const parsed = parseReviewResponse({ content: [{ type: 'text', text: '{kaputt' }] });
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toMatch(/JSON/);
    });

    test('rejects JSON that does not match the expected shape', () => {
      const parsed = parseReviewResponse({ content: [{ type: 'text', text: '{"summary": "ok"}' }] });
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toMatch(/Schema/);
    });
  });

  describe('hasBlockingFindings', () => {
    test('passes with only low and medium findings', () => {
      const result = makeResult({
        findings: [makeFinding({ severity: 'low' }), makeFinding({ severity: 'medium' })],
      });
      expect(hasBlockingFindings(result)).toBe(false);
    });

    test('blocks on high or critical findings even if verdict is pass', () => {
      expect(hasBlockingFindings(makeResult({ findings: [makeFinding({ severity: 'high' })] }))).toBe(true);
      expect(hasBlockingFindings(makeResult({ findings: [makeFinding({ severity: 'critical' })] }))).toBe(true);
    });

    test('blocks on verdict fail even without findings', () => {
      expect(hasBlockingFindings(makeResult({ verdict: 'fail' }))).toBe(true);
    });
  });

  describe('renderComment', () => {
    test('renders a pass without findings', () => {
      const md = renderComment('Test-Review', makeResult(), { model: 'modell-x', job: 'job-y' });
      expect(md).toContain('✅ pass');
      expect(md).toContain('Keine Findings.');
      expect(md).toContain('modell-x');
      expect(md).toContain('job-y');
    });

    test('renders findings as table rows and details blocks', () => {
      const result = makeResult({
        verdict: 'fail',
        findings: [makeFinding({ severity: 'high', title: 'Echtes Problem' })],
      });
      const md = renderComment('Test-Review', result);
      expect(md).toContain('❌ fail');
      expect(md).toContain('| 🟠 high | **Echtes Problem** |');
      expect(md).toContain('<details>');
      expect(md).toContain('**Empfehlung:** Empfehlung');
    });

    test('includes a truncation notice when the diff was cut', () => {
      const md = renderComment('Test-Review', makeResult(), { truncated: true });
      expect(md).toContain('gekürzt');
    });
  });

  describe('FINDINGS_SCHEMA', () => {
    test('forbids additional properties and requires all finding fields', () => {
      expect(FINDINGS_SCHEMA.additionalProperties).toBe(false);
      expect(FINDINGS_SCHEMA.required).toEqual(['summary', 'verdict', 'findings']);
      const finding = FINDINGS_SCHEMA.properties.findings.items;
      expect(finding.additionalProperties).toBe(false);
      expect(finding.required).toContain('severity');
      expect(finding.properties.severity.enum).toEqual(['low', 'medium', 'high', 'critical']);
    });
  });
});
