/**
 * `tsx src/cli/renderClient.ts <clientId>` prints, as JSON, what `vapi:sync` would send for that
 * client's default language. Offline: no network and no database, so reservation tools (which come
 * from the database) are not included. The URL and credential id are stand-ins.
 */
import { loadClient } from '../config/loadClient.js';
import { FileKnowledgeSource } from '../knowledge/KnowledgeSource.js';
import { renderCallOutcomeOutput } from '../vapi/callReporting.js';
import { renderAssistant } from '../vapi/render.js';

const clientId = process.argv[2] ?? '';

const config = loadClient(clientId);
const faq = await new FileKnowledgeSource().listFaq(clientId);
const rendered = renderAssistant(config, config.languages.default, faq, {
  baseUrl: 'https://example.invalid',
  credentialId: 'stand-in-credential-id',
});

process.stdout.write(
  JSON.stringify(
    {
      assistant: rendered.assistant,
      tools: [
        rendered.tool,
        rendered.topicTool,
        ...rendered.handoffTools.map((handoff) => handoff.payload),
        ...rendered.reservationTools.map((reservation) => reservation.payload),
        ...(rendered.transferTool ? [rendered.transferTool] : []),
      ],
      callOutcome: renderCallOutcomeOutput(config, faq),
    },
    null,
    2,
  ) + '\n',
);
