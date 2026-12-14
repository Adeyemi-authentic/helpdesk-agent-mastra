import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { helpdeskAgent } from './agents/helpdesk-agent';
import { chatRoutes } from './server/chat-routes';
import { rateLimit } from './server/rate-limit';
import { citationAccuracyScorer, correctBehaviourScorer } from './scorers/helpdesk-scorers';

export const mastra = new Mastra({
  agents: { helpdeskAgent },
  scorers: { correctBehaviourScorer, citationAccuracyScorer },
  server: {
    apiRoutes: chatRoutes,
    middleware: [{ path: '/chat', handler: rateLimit }, { path: '/api/*', handler: rateLimit }],
  },
  storage: new LibSQLStore({
    id: 'mastra-storage',
    url: process.env.TURSO_DATABASE_URL || 'file:./mastra.db',
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  }),
});
