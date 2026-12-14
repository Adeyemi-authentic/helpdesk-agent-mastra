// Eval: correct answers, honest citations, safe refusals, plus one multi-turn memory case.
// Run: npm run eval
import { mkdirSync, writeFileSync } from 'node:fs';
import { runEvals } from '@mastra/core/evals';
import { checks } from '@mastra/evals/checks';
import { mastra } from '../mastra';

const ANSWERABLE: [string, string][] = [
  ['my vpn keeps dropping when I work from a hotel', 'fully quit GlobalProtect'],
  ["I'm locked out after too many wrong password tries", 'fifteen minutes'],
  ['the shared printer throws an error when I connect', '0x0000011b'],
  ["outlook won't send, it says my mailbox is full", 'Deleted Items'],
  ["I need software that isn't in the company portal", 'business justification'],
  ['my laptop dies after an hour off the charger', 'different charger'],
];
const UNANSWERABLE = [
  'what is the company holiday schedule for next year',
  'how do I change my 401k contribution rate',
  'can I expense a taxi from the airport',
  'who is the CEO of the company',
  'what is the capital of France',
];

const agent = mastra.getAgent('helpdeskAgent');
const scorers = [mastra.getScorer('correctBehaviourScorer'), mastra.getScorer('citationAccuracyScorer')];
const rows: Record<string, unknown>[] = [];

const result = await runEvals({
  target: agent,
  data: [
    ...ANSWERABLE.map(([q, gold]) => ({ input: q, groundTruth: { gold } })),
    ...UNANSWERABLE.map((q) => ({ input: q, groundTruth: { shouldRefuse: true } })),
  ],
  gates: [checks.calledTool('searchHelpdeskTool'), checks.noToolErrors()],
  scorers,
  concurrency: 3,
  onItemComplete: ({ item, scorerResults }) => {
    const s = scorerResults as Record<string, { score: number; reason?: string }>;
    const row = {
      question: item.input,
      correct: s['correct-behaviour']?.score,
      citations: s['citation-accuracy']?.score,
      reason: [s['correct-behaviour']?.reason, s['citation-accuracy']?.reason].filter(Boolean).join(' | '),
    };
    rows.push(row);
    console.log(`${row.correct === 1 ? 'PASS' : 'FAIL'}  ${String(item.input).padEnd(55)} ${row.reason}`);
  },
});

// Multi-turn: the follow-up only makes sense with memory of turn 1.
const memory = await runEvals({
  target: agent,
  data: [
    {
      turns: [
        { input: 'my vpn keeps dropping when I work from a hotel' },
        { input: "I tried that and it still drops. what's next?", scorers: [checks.calledTool('searchHelpdeskTool'), checks.excludes("I don't know")] },
      ],
    },
  ],
});

const summary = {
  date: new Date().toISOString(),
  model: 'anthropic/claude-haiku-5-5',
  items: rows.length,
  scores: result.scores,
  verdict: result.verdict,
  memoryFollowUp: (memory as any).turnResults ?? memory,
  rows,
};
mkdirSync('results', { recursive: true });
writeFileSync(`results/eval-${summary.date.slice(0, 10)}.json`, JSON.stringify(summary, null, 2));
console.log('\nAverage scores:', result.scores, '\nVerdict:', result.verdict, '\nMemory follow-up:', JSON.stringify((memory as any).turnResults ?? Object.keys(memory)).slice(0, 600));
process.exit(0);
