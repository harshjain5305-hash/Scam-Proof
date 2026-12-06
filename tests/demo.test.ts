import { describe, expect, it } from 'vitest';
import { applyGroundingAndConsistencyChecks } from '../lib/checks.js';
import { getDemoReport, SAMPLE_CASES } from '../src/demoData.js';

describe('Offline demo scenarios and reports', () => {
  it('returns valid, verbatim-grounded reports for all 5 sample scenarios', () => {
    expect(SAMPLE_CASES).toHaveLength(5);

    for (const sample of SAMPLE_CASES) {
      const report = getDemoReport(sample.mode, sample.text);
      expect(report.mode).toBe(sample.mode);

      const checked = applyGroundingAndConsistencyChecks(report, sample.text, sample.mode);
      expect(checked.ok).toBe(true);
      if (checked.ok) {
        expect(checked.droppedEvidenceCount).toBe(0);
      }
    }
  });

  it('returns a grounded uncertain preview for custom text in demo mode', () => {
    const customText = 'This is a custom test message pasted locally while offline demo mode is active.';
    const report = getDemoReport('conversation', customText);
    expect(report.risk_level).toBe('uncertain');
    expect(report.manipulation_stages).toHaveLength(1);

    const checked = applyGroundingAndConsistencyChecks(report, customText, 'conversation');
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.droppedEvidenceCount).toBe(0);
    }
  });
});
