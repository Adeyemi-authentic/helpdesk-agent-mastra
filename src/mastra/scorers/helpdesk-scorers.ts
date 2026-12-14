// Deterministic scorers (no judge LLM, zero cost), ported from the Python eval:
// answer correctness, citation accuracy, refusal accuracy.
import { createScorer } from '@mastra/core/evals';
import { getAssistantMessageFromRunOutput } from '@mastra/evals/scorers/utils';
import { verifyCitations } from '../rag/retrieval';

const isRefusal = (t: string) => /i don't know based on the helpdesk documents/i.test(t.replace(/’/g, "'"));

type Truth = { gold?: string; shouldRefuse?: boolean };

/** Answerable questions: answered (not refused) AND the gold fact appears. Refusal questions: refused. */
export const correctBehaviourScorer = createScorer({
  id: 'correct-behaviour',
  description: 'Answers answerable questions with the known-correct fact; refuses unanswerable ones.',
  type: 'agent',
})
  .preprocess(({ run }) => {
    const text = getAssistantMessageFromRunOutput(run.output) ?? '';
    return { text, refused: isRefusal(text) };
  })
  .generateScore(({ run, results }) => {
    const truth = (run.groundTruth ?? {}) as Truth;
    const { text, refused } = results.preprocessStepResult;
    if (truth.shouldRefuse) return refused ? 1 : 0;
    return !refused && truth.gold && text.toLowerCase().includes(truth.gold.toLowerCase()) ? 1 : 0;
  })
  .generateReason(({ run, results, score }) => {
    const truth = (run.groundTruth ?? {}) as Truth;
    const { refused } = results.preprocessStepResult;
    if (truth.shouldRefuse) return score ? 'Correctly refused.' : 'Answered a question the docs do not cover.';
    if (refused) return 'False refusal: the docs do cover this.';
    return score ? `Contains gold fact "${truth.gold}".` : `Missing gold fact "${truth.gold}".`;
  });

/** Share of quoted citations that are genuine substrings of the cited file. Refusals score 1 (nothing to verify). */
export const citationAccuracyScorer = createScorer({
  id: 'citation-accuracy',
  description: 'Checks every quoted source span really appears in the cited document.',
  type: 'agent',
})
  .preprocess(({ run }) => {
    const text = getAssistantMessageFromRunOutput(run.output) ?? '';
    return { refused: isRefusal(text), ...verifyCitations(text) };
  })
  .generateScore(({ results }) => {
    const r = results.preprocessStepResult;
    if (r.refused) return 1;
    return r.total === 0 ? 0 : r.verified / r.total;
  })
  .generateReason(({ results }) => {
    const r = results.preprocessStepResult;
    if (r.refused) return 'Refusal: no citations needed.';
    if (r.total === 0) return 'Answered without any citations.';
    return `${r.verified}/${r.total} quotes verified.${r.failures.length ? ' Failed: ' + r.failures.join('; ') : ''}`;
  });
