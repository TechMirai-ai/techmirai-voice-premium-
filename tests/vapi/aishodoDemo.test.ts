/**
 * aishodo-demo: a Japanese-only, booking-free client with its own system prompt and a callback
 * tool that also takes a spoken phone number (WO-AISHODO-DEMO-2).
 */
import express from 'express';
import request from 'supertest';
import { describe, expect, test } from 'vitest';

import { loadClient } from '../../src/config/loadClient.js';
import { FileKnowledgeSource } from '../../src/knowledge/KnowledgeSource.js';
import { callbackRequestRouter } from '../../src/routes/callbackRequest.js';
import { renderAssistant } from '../../src/vapi/render.js';

const CLIENT_ID = 'aishodo-demo';

async function render(clientId: string) {
  const config = loadClient(clientId);
  const faq = await new FileKnowledgeSource().listFaq(clientId);
  return renderAssistant(config, 'ja', faq, {
    baseUrl: 'https://example.test',
    credentialId: 'cred-1',
  });
}

describe('aishodo-demo render', () => {
  test('uses its own system prompt, followed by the shared ending and classification rules', async () => {
    const rendered = await render(CLIENT_ID);
    const prompt = rendered.assistant.model.messages[0]?.content ?? '';

    expect(prompt.startsWith(loadClient(CLIENT_ID).promptOverrides?.systemPrompt ?? '?')).toBe(
      true,
    );
    expect(prompt).toContain('Call classification (silent, once per call):');
    expect(prompt).not.toMatch(/book(ed|ing)?\b|reserv|appointment|予約/i);
  });

  test('has no booking, handoff or transfer tool', async () => {
    const rendered = await render(CLIENT_ID);

    expect(rendered.reservationTools).toEqual([]);
    expect(rendered.handoffTools).toEqual([]);
    expect(rendered.transferTool).toBeUndefined();
  });

  test('the callback tool requires a phone number; other clients are unchanged', async () => {
    const aishodo = await render(CLIENT_ID);
    const sakura = await render('sakura-seikotsuin');

    expect(aishodo.tool.function.parameters.required).toEqual(['callerName', 'callerPhone']);
    expect(Object.keys(sakura.tool.function.parameters.properties)).toEqual([
      'callerName',
      'reason',
    ]);
  });
});

/** Posts one `request_callback` tool call to the route and returns what it saved and answered. */
async function post(
  clientId: string,
  args: Record<string, unknown>,
  callExtras: Record<string, unknown> = {},
) {
  const saved: { callerPhone: string }[] = [];
  const app = express();
  app.use(express.json());
  app.use(
    callbackRequestRouter({
      resolver: { resolve: () => ({ clientId, language: 'ja' }) },
      callbacks: {
        create: (input: { callerPhone: string }) => {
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
        assistant: { name: `${clientId}--ja` },
        toolCallList: [
          { id: 't1', type: 'function', function: { name: 'request_callback', arguments: args } },
        ],
      },
    });
  return { saved, body: response.body as { results: { error?: string }[] } };
}

describe.each(['sakura-seikotsuin', 'kanto-city-gas-demo', 'techmirai-ai'])(
  '%s: callback with no phone number from the model',
  (clientId) => {
    const args = { callerName: 'テスト', reason: 'test reason' };
    const record = {
      clientId,
      callId: 'call-1',
      language: 'ja',
      callerName: 'テスト',
      reason: 'test reason',
    };

    test('saves the placeholder when the call carries no number', async () => {
      const { saved, body } = await post(clientId, args);

      expect(saved).toEqual([{ ...record, callerPhone: '000-0000-0000' }]);
      expect(body.results[0]?.error).toBeUndefined();
    });

    test("saves the call's own number when it has one", async () => {
      const { saved } = await post(clientId, args, {
        assistantOverrides: { variableValues: { callerPhone: '09000002222' } },
      });

      expect(saved).toEqual([{ ...record, callerPhone: '09000002222' }]);
    });

    test.each([9000001111, null, true, ['09000001111'], { number: '09000001111' }])(
      'ignores a callerPhone from the model that is not text: %j',
      async (callerPhone) => {
        const { saved, body } = await post(clientId, { ...args, callerPhone });

        expect(saved).toEqual([{ ...record, callerPhone: '000-0000-0000' }]);
        expect(body.results[0]?.error).toBeUndefined();
      },
    );
  },
);

describe('callback request with a spoken phone number', () => {
  test('saves the spoken number in national form', async () => {
    const { saved } = await post(CLIENT_ID, {
      callerName: 'テスト',
      callerPhone: '０９０-0000-1111',
    });

    expect(saved[0]?.callerPhone).toBe('09000001111');
  });

  test('rejects a number that is not a phone number', async () => {
    const { saved, body } = await post(CLIENT_ID, { callerName: 'テスト', callerPhone: '123' });

    expect(saved).toEqual([]);
    expect(body.results[0]?.error).toMatch(/callerPhone/);
  });

  test('rejects a number that is not text', async () => {
    const { saved, body } = await post(CLIENT_ID, {
      callerName: 'テスト',
      callerPhone: 9000001111,
    });

    expect(saved).toEqual([]);
    expect(body.results[0]?.error).toMatch(/callerPhone/);
  });

  test('ignores a number for a client that does not collect one', async () => {
    const { saved } = await post('sakura-seikotsuin', {
      callerName: 'テスト',
      callerPhone: '090-0000-1111',
    });

    expect(saved[0]?.callerPhone).toBe('000-0000-0000');
  });
});
