/**
 * world-diesel-demo: an English-only, booking-free client with its own system prompt and the
 * normal callback tool (name + reason; the caller's number comes from the /talk page).
 */
import express from 'express';
import request from 'supertest';
import { describe, expect, test } from 'vitest';

import { loadClient } from '../../src/config/loadClient.js';
import { FileKnowledgeSource } from '../../src/knowledge/KnowledgeSource.js';
import { callbackRequestRouter } from '../../src/routes/callbackRequest.js';
import { renderAssistant } from '../../src/vapi/render.js';

const CLIENT_ID = 'world-diesel-demo';
const REASON =
  'Engine: Caterpillar 3516 generator; Part: ECM; Part no.: 151-4790; Serial: BDB01234; ' +
  'Use: generator; Programming: unknown; Country: United Arab Emirates; WhatsApp OK: yes';

async function render(clientId: string, language: string) {
  const config = loadClient(clientId);
  const faq = await new FileKnowledgeSource().listFaq(clientId);
  return renderAssistant(config, language, faq, {
    baseUrl: 'https://example.test',
    credentialId: 'cred-1',
  });
}

describe('world-diesel-demo render', () => {
  test('uses its own prompt, followed by the shared ending and classification rules', async () => {
    const rendered = await render(CLIENT_ID, 'en');
    const prompt = rendered.assistant.model.messages[0]?.content ?? '';

    expect(prompt.startsWith(loadClient(CLIENT_ID).promptOverrides?.systemPrompt ?? '?')).toBe(
      true,
    );
    expect(prompt).toContain('Call classification (silent, once per call):');
    expect(prompt).not.toMatch(/book(ed|ing)?\b|reserv|appointment/i);
  });

  test('has no booking, handoff or transfer tool', async () => {
    const rendered = await render(CLIENT_ID, 'en');

    expect(rendered.reservationTools).toEqual([]);
    expect(rendered.handoffTools).toEqual([]);
    expect(rendered.transferTool).toBeUndefined();
  });

  test('the callback tool takes a name and a reason only', async () => {
    const rendered = await render(CLIENT_ID, 'en');

    expect(Object.keys(rendered.tool.function.parameters.properties)).toEqual([
      'callerName',
      'reason',
    ]);
    expect(rendered.tool.function.parameters.required).toEqual(['callerName']);
  });

  test('copies the voice, transcriber and model of the techmirai-ai English member', async () => {
    const mine = (await render(CLIENT_ID, 'en')).assistant;
    const theirs = (await render('techmirai-ai', 'en')).assistant;

    expect(mine.voice).toEqual(theirs.voice);
    expect(mine.transcriber).toEqual(theirs.transcriber);
    expect(mine.model.provider).toBe(theirs.model.provider);
    expect(mine.model.model).toBe(theirs.model.model);
  });

  test('speaks the recording notice in the first message', async () => {
    const { assistant } = await render(CLIENT_ID, 'en');

    expect(assistant.firstMessage).toContain('This call is recorded');
  });
});

/** Posts one `request_callback` tool call to the route and returns what it saved. */
async function post(args: Record<string, unknown>, callExtras: Record<string, unknown> = {}) {
  const saved: { callerPhone: string; reason: string | null }[] = [];
  const app = express();
  app.use(express.json());
  app.use(
    callbackRequestRouter({
      resolver: { resolve: () => ({ clientId: CLIENT_ID, language: 'en' }) },
      callbacks: {
        create: (input: { callerPhone: string; reason: string | null }) => {
          saved.push(input);
          return Promise.resolve({ id: 'cb-1', ...input });
        },
      } as never,
      notifier: { notify: () => Promise.resolve() },
    }),
  );
  const response = await request(app)
    .post('/callback-request')
    .send({
      message: {
        type: 'tool-calls',
        call: { id: 'call-1', ...callExtras },
        assistant: { name: `${CLIENT_ID}--en` },
        toolCallList: [
          { id: 't1', type: 'function', function: { name: 'request_callback', arguments: args } },
        ],
      },
    });
  return { saved, body: response.body as { results: { error?: string }[] } };
}

describe('world-diesel-demo callback', () => {
  test('saves the whole reason line with the number typed on the call page', async () => {
    const { saved, body } = await post(
      { callerName: 'Ali', reason: REASON },
      { assistantOverrides: { variableValues: { callerPhone: '09000002222' } } },
    );

    expect(body.results[0]?.error).toBeUndefined();
    expect(saved).toEqual([
      expect.objectContaining({ callerPhone: '09000002222', reason: REASON }),
    ]);
  });

  test('ignores a phone number the model passes', async () => {
    const { saved } = await post(
      { callerName: 'Ali', reason: REASON, callerPhone: '090-0000-1111' },
      { assistantOverrides: { variableValues: { callerPhone: '09000002222' } } },
    );

    expect(saved[0]?.callerPhone).toBe('09000002222');
  });

  test('a typical reason line is well inside the reason limit', () => {
    expect(REASON.length).toBeLessThan(250);
  });
});
