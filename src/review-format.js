// Reine, testbare Logik des Agent-Reviews (Phase 3): Schema, Diff-Kürzung,
// Antwort-Parsing und Markdown-Rendering. Der CI-Einstiegspunkt liegt in
// scripts/agent-review.js und enthält nur noch I/O (git, API-Aufruf, Dateien).

const MAX_DIFF_CHARS = 180_000; // ~45k Tokens; größere Diffs werden mit Hinweis gekürzt

const FINDINGS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'verdict', 'findings'],
  properties: {
    summary: {
      type: 'string',
      description: 'Zwei bis vier Sätze Gesamteinschätzung des Diffs, auf Deutsch.',
    },
    verdict: {
      type: 'string',
      enum: ['pass', 'fail'],
      description: 'fail nur bei Findings, die einen Merge blockieren sollen.',
    },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['severity', 'title', 'file', 'description', 'recommendation'],
        properties: {
          severity: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
          title: { type: 'string' },
          file: { type: 'string', description: 'Betroffene Datei, oder "-" wenn übergreifend.' },
          description: { type: 'string' },
          recommendation: { type: 'string' },
        },
      },
    },
  },
};

function severityEmoji(severity) {
  return { low: '⚪', medium: '🟡', high: '🟠', critical: '🔴' }[severity] || '⚪';
}

// Kürzt an der letzten vollständigen Zeile vor maxChars, damit kein halber
// Diff-Hunk im Prompt landet.
function truncateDiff(diff, maxChars = MAX_DIFF_CHARS) {
  if (diff.length <= maxChars) {
    return { diff, truncated: false };
  }
  let cut = diff.lastIndexOf('\n', maxChars);
  if (cut <= 0) {
    cut = maxChars;
  }
  const truncatedDiff = `${diff.slice(0, cut)}\n\n[... Diff gekürzt: ${diff.length} Zeichen insgesamt, ${cut} übernommen ...]`;
  return { diff: truncatedDiff, truncated: true };
}

// Extrahiert das strukturierte Review-Ergebnis aus einer Messages-API-Antwort.
// Liefert nie eine Exception, sondern { ok, result } bzw. { ok, error }.
function parseReviewResponse(response) {
  const block = (response.content || []).find((b) => b.type === 'text');
  if (!block) {
    return { ok: false, error: 'Antwort enthält keinen Text-Block.' };
  }
  let result;
  try {
    result = JSON.parse(block.text);
  } catch (err) {
    return { ok: false, error: `Antwort ist kein gültiges JSON: ${err.message}` };
  }
  if (!result || typeof result !== 'object' || !Array.isArray(result.findings)) {
    return { ok: false, error: 'Antwort entspricht nicht dem erwarteten Schema.' };
  }
  return { ok: true, result };
}

function hasBlockingFindings(result) {
  return (
    result.verdict === 'fail' ||
    result.findings.some((f) => f.severity === 'high' || f.severity === 'critical')
  );
}

function renderComment(label, result, { truncated = false, model = '-', job = '-' } = {}) {
  const icon = result.verdict === 'pass' ? '✅' : '❌';
  const lines = [`### 🤖 ${label}: ${icon} ${result.verdict}`, '', result.summary, ''];
  if (truncated) {
    lines.push('> ⚠️ Der Diff war zu groß und wurde für das Review gekürzt.', '');
  }
  if (result.findings.length === 0) {
    lines.push('Keine Findings.');
  } else {
    lines.push('| Severity | Finding | Datei |', '| --- | --- | --- |');
    for (const f of result.findings) {
      lines.push(`| ${severityEmoji(f.severity)} ${f.severity} | **${f.title}** | \`${f.file}\` |`);
    }
    lines.push('');
    for (const f of result.findings) {
      lines.push(`<details><summary>${severityEmoji(f.severity)} ${f.title}</summary>`, '');
      lines.push(f.description, '', `**Empfehlung:** ${f.recommendation}`, '', '</details>', '');
    }
  }
  lines.push('', `<sub>Modell: ${model} · Job: ${job}</sub>`);
  return lines.join('\n');
}

module.exports = {
  FINDINGS_SCHEMA,
  MAX_DIFF_CHARS,
  severityEmoji,
  truncateDiff,
  parseReviewResponse,
  hasBlockingFindings,
  renderComment,
};
