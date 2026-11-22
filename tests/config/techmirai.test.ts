/** TechMirai's own client: its config, the consultation rules, its prompt and its archive isolation. */
import { describe, expect, test } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { readFileSync } from 'node:fs';

import { loadClient } from '../../src/config/loadClient.js';
import { parseClientConfig } from '../../src/config/schema.js';
import { resolveArchiveDestination } from '../../src/google/archiveDestination.js';
import { FileKnowledgeSource } from '../../src/knowledge/KnowledgeSource.js';
import { buildSystemPrompt } from '../../src/vapi/promptTemplate.js';
import { renderAssistant } from '../../src/vapi/render.js';
import { captureIssues, REAL_CLIENTS_DIR } from '../helpers/clientFixtures.js';
import path from 'node:path';

const ID = 'techmirai-ai';

/**
 * The FAQ markdown headings (`### V1 …` – `### L3 …`) are the human numbering; the yaml ids are the
 * readable slugs the call-topic classifier and the staff dashboard show. This is the one place that
 * ties them together, so a heading and its id can never drift apart silently.
 */
const FAQ_ID_BY_HEADING: Readonly<Record<string, string>> = {
  v1: 'what-is-techmirai-ai',
  v2: 'what-it-can-do-on-a-call',
  v3: 'who-it-is-for',
  v4: 'vs-phone-menu',
  v5: 'demo',
  v6: 'current-limitations',
  v7: 'after-hours-and-peak-times',
  v8: 'supported-languages',
  v9: 'when-it-cannot-answer',
  v10: 'transfer-to-human-agent',
  v11: 'reseller-own-brand',
  v12: 'messages-and-callbacks',
  v13: 'after-call-visibility',
  v14: 'made-up-answers',
  v15: 'call-data-safety',
  v16: 'call-recording',
  v17: 'urgent-and-emergency-calls',
  v18: 'control-what-it-says',
  v19: 'how-a-pilot-works',
  v20: 'what-we-need-to-start',
  v21: 'phone-number-connection',
  v22: 'pricing',
  v23: 'use-outside-call-centres',
  v24: 'crm-and-booking-integration',
  w1: 'offerings-besides-voice-agent',
  w2: 'one-week-website',
  w3: 'ecosystem-website',
  w4: 'editing-the-website',
  w5: 'which-option-to-choose',
  w6: 'online-shops',
  c1: 'who-is-techmirai-ai',
  c2: 'customers-and-case-studies',
  c3: 'contact-and-book-demo',
  c4: 'english-or-japanese',
  l1: 'am-i-speaking-to-an-ai',
  l2: 'transfer-me-to-a-person',
  l3: 'when-staff-will-contact-me',
};
const TOPIC_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

function expectConfigError(fn: () => unknown, pattern: RegExp): void {
  const { issues } = captureIssues(fn);
  expect(issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n')).toMatch(pattern);
}
const document = (): Record<string, any> =>
  parseYaml(readFileSync(path.join(REAL_CLIENTS_DIR, ID, 'client.yaml'), 'utf8')) as Record<
    string,
    any
  >;
const mutated = (change: (draft: Record<string, any>) => void) => {
  const draft = structuredClone(document());
  change(draft);
  return () => parseClientConfig(draft, ID);
};

describe('clients/techmirai-ai/client.yaml', () => {
  const config = loadClient(ID);

  test('loads, is its own client, is live, and has transfer switched off', () => {
    expect(config.clientId).toBe(ID);
    expect(config.status).toBe('live');
    expect(config.transfer).toBeUndefined();
    expect(config.consultation?.contactEmail).toBe('info@techmirai-ai.com');
  });

  test('staff contact hours are Monday to Friday 09:00-18:00 Japan time, with no holiday claim', () => {
    const { hours } = config.business;
    expect(hours.timezone).toBe('Asia/Tokyo');
    for (const day of ['mon', 'tue', 'wed', 'thu', 'fri'] as const) {
      expect(hours.weekly[day]).toEqual({ open: '09:00', close: '18:00' });
    }
    expect(hours.weekly.sat).toBe('closed');
    expect(hours.weekly.sun).toBe('closed');
    expect(hours.closedOnNationalHolidays).toBeUndefined();
    expect(config.consultation?.contactHours.en).toBe(
      'on weekdays between 9 a.m. and 6 p.m. Japan time',
    );
  });

  test('SMS: alphanumeric sender "TechMirai", Japanese mobiles only, 24 h cooldown, 20 a day', () => {
    const sms = config.notifications?.sms;
    expect(sms?.senderId).toBe('TechMirai');
    expect(sms?.allowedCountryCodes).toEqual(['+81']);
    expect(sms?.allowedNumberPrefixes).toEqual(['+8170', '+8180', '+8190']);
    expect(sms?.consultationCooldownHours).toBe(24);
    expect(sms?.maxPerDay).toBe(20);
  });

  test('LINE recipients are TechMirai’s own env var names (a list, so a group id can be added)', () => {
    expect(config.notifications?.line?.recipientEnvs).toEqual(['LINE_TECHMIRAI_STAFF_USER_ID']);
  });

  test('its FAQ is the FAQ v2 file, entry for entry', () => {
    const markdown = readFileSync(
      path.join(REAL_CLIENTS_DIR, '..', 'techmirai-ai-FAQ-v2.1.md'),
      'utf8',
    );
    const headings = [...markdown.matchAll(/^### (\w+) /gm)].map((m) => m[1]!.toLowerCase());
    // Every heading has a mapped id, and the yaml holds exactly those ids, in the same order.
    expect(headings.filter((heading) => !(heading in FAQ_ID_BY_HEADING))).toEqual([]);
    expect(config.faq.map((entry) => entry.id)).toEqual(
      headings.map((heading) => FAQ_ID_BY_HEADING[heading]),
    );
    for (const entry of config.faq) {
      const heading = Object.keys(FAQ_ID_BY_HEADING).find(
        (key) => FAQ_ID_BY_HEADING[key] === entry.id,
      )!;
      const id = heading.toUpperCase();
      const block = markdown.split(new RegExp(`^### ${id} `, 'm'))[1]!.split(/^### /m)[0]!;
      for (const language of ['en', 'ja'] as const) {
        expect(block).toContain(`- ${language.toUpperCase()} answer: ${entry.answer[language]}`);
        expect(block).toContain(
          `- ${language.toUpperCase()} question: ${entry.question[language]}`,
        );
      }
    }
  });

  test('the written company name is TechMirai AI; the SPOKEN name is a config value per language', () => {
    expect(config.business.name.en).toBe('TechMirai AI');
    expect(config.business.namePronunciation).toEqual({
      ja: 'テックミライAI',
      en: 'Tech Mirai AI',
    });
  });

  test('no Japanese line uses お申し込み (application); the failure lines say ご依頼 (request)', () => {
    const text = readFileSync(path.join(REAL_CLIENTS_DIR, ID, 'client.yaml'), 'utf8');
    expect(text).not.toContain('お申し込み');
    expect(config.consultation?.scripts.failed.ja).toContain('ご依頼を保存できませんでした');
    expect(config.scripts.callbackFailed.ja).toContain('ご依頼を保存できませんでした');
  });

  test('L3 says staff contact the caller only IF a request is left (FAQ v2.1)', () => {
    const l3 = config.faq.find((e) => e.id === FAQ_ID_BY_HEADING.l3);
    expect(l3?.answer.en?.startsWith('If you leave a request')).toBe(true);
    expect(l3?.answer.ja?.startsWith('ご依頼をお預かりした場合は')).toBe(true);
  });

  test('L2 and L3 say weekdays', () => {
    const answer = (id: string) => config.faq.find((e) => e.id === id)?.answer.en ?? '';
    expect(answer(FAQ_ID_BY_HEADING.l2!)).toContain(
      'weekdays between 9 a.m. and 6 p.m. Japan time',
    );
    expect(answer(FAQ_ID_BY_HEADING.l3!)).toContain(
      'weekdays between 9 a.m. and 6 p.m. Japan time',
    );
  });

  test('every FAQ id is a unique call-topic slug that is not a reserved topic', () => {
    const ids = config.faq.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(TOPIC_ID_PATTERN);
      expect(['other', 'unresolved']).not.toContain(id);
    }
  });
});

describe('consultation rules', () => {
  test('a script missing a language is a config error', () => {
    expectConfigError(
      mutated((d) => delete d.consultation.scripts.saved.en),
      /consultation\.scripts\.saved\.en/,
    );
  });

  test('an unknown placeholder in a consultation script is a config error', () => {
    expectConfigError(
      mutated((d) => (d.consultation.scripts.saved.en = 'Hi [[patientName]]')),
      /unknown placeholder "\[\[patientName\]\]"/,
    );
  });

  test('a consultation client must not have transfer switched on', () => {
    expectConfigError(
      mutated((d) => {
        d.transfer = { ...loadClient('sakura-seikotsuin').transfer };
      }),
      /transfer\.enabled/,
    );
  });

  test('SMS notifications need consultation templates; LINE needs the staff alert', () => {
    expectConfigError(
      mutated((d) => delete d.notifications.sms.consultationTemplates),
      /notifications\.sms\.consultationTemplates/,
    );
    expectConfigError(
      mutated((d) => delete d.notifications.line.consultationTemplate),
      /notifications\.line\.consultationTemplate/,
    );
  });

  test('consultation SMS needs the per-number cooldown (the per-recipient cap cannot limit it)', () => {
    expectConfigError(
      mutated((d) => delete d.notifications.sms.consultationCooldownHours),
      /consultationCooldownHours/,
    );
  });

  test('a link in the consultation SMS template is refused; the e-mail comes from a placeholder', () => {
    expectConfigError(
      mutated(
        (d) => (d.notifications.sms.consultationTemplates.en = 'See https://techmirai-ai.com'),
      ),
      /must not contain a URL/,
    );
  });

  test('an unknown LINE placeholder is refused', () => {
    expectConfigError(
      mutated((d) => (d.notifications.line.consultationTemplate += '\n[[secret]]')),
      /unknown placeholder "\[\[secret\]\]"/,
    );
  });

  test('allowedNumberPrefixes must look like "+8190"', () => {
    expectConfigError(
      mutated((d) => (d.notifications.sms.allowedNumberPrefixes = ['090'])),
      /allowedNumberPrefixes/,
    );
  });
});

describe('prompt and tools', () => {
  const config = loadClient(ID);
  const faq = () => new FileKnowledgeSource().listFaq(ID);

  test.each(['ja', 'en'])(
    'the %s prompt runs the consultation flow, not callbacks or transfer',
    async (language) => {
      const prompt = buildSystemPrompt(config, language, await faq());

      expect(prompt).toContain('Consultation requests');
      expect(prompt).toContain('request_consultation');
      expect(prompt).not.toContain('request_callback');
      expect(prompt).not.toContain('Staff transfer');
      expect(prompt).toContain('cannot transfer calls');
      expect(prompt).toContain('phone_source "caller_id"');
      expect(prompt).toContain('phone_source "spoken"');
      expect(prompt).not.toMatch(/\bclinic\b|\bpatient/i);
    },
  );

  test('the hours line states no holiday claim to the model', async () => {
    const prompt = buildSystemPrompt(config, 'en', await faq());

    expect(prompt).not.toContain('Closed on national holidays');
  });

  test('each squad member gets request_consultation as its primary tool, and no transfer tool', async () => {
    for (const member of ['ja', 'ja-return', 'en']) {
      const rendered = renderAssistant(config, member, await faq(), {
        baseUrl: 'https://example.invalid',
        credentialId: 'cred',
        services: [],
      });

      expect(rendered.tool.function.name).toBe('request_consultation');
      expect(rendered.tool.server?.url).toBe(
        'https://example.invalid/api/voice/request-consultation',
      );
      expect(Object.keys(rendered.tool.function.parameters.properties)).toEqual([
        'contact_name',
        'phone_source',
        'spoken_phone',
        'reason',
        'language',
      ]);
      expect(rendered.transferTool).toBeUndefined();
    }
  });

  test('the greetings speak the pronunciation names; written text keeps the real name', async () => {
    const rendered = await Promise.all(
      ['ja', 'en'].map(async (member) =>
        renderAssistant(config, member, await faq(), {
          baseUrl: 'https://example.invalid',
          credentialId: 'cred',
          services: [],
        }),
      ),
    );

    expect(rendered[0]?.assistant.firstMessage).toContain('テックミライAI受付のAI音声エージェント');
    expect(rendered[0]?.assistant.firstMessage).not.toContain('TechMirai');
    expect(rendered[1]?.assistant.firstMessage).toContain('Thank you for calling Tech Mirai AI.');
    expect(rendered[1]?.assistant.firstMessage).not.toContain('TechMirai');
  });

  test('the greeting keeps the recording notice', () => {
    expect(config.scripts.greeting.ja).toContain('この通話は録音されます');
    expect(config.scripts.englishGreeting.en).toContain('This call is recorded');
    expect(config.scripts.returningGreeting.en).toContain('This call is recorded');
  });
});

describe('archive isolation', () => {
  const DEMO_ENV = {
    GOOGLE_ARCHIVE_SHEET_ID: 'demo-sheet',
    GOOGLE_ARCHIVE_DRIVE_FOLDER_ID: 'demo-audio',
    GOOGLE_ARCHIVE_TRANSCRIPT_FOLDER_ID: 'demo-transcripts',
  };

  test('it does not opt in to the shared demo archive', () => {
    expect(loadClient(ID).archive.sharedDemoArchive).toBeUndefined();
  });

  test('with its own variables unset it fails closed — even though the demo archive is set', () => {
    const result = resolveArchiveDestination(ID, loadClient, DEMO_ENV);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain('GOOGLE_ARCHIVE_TECHMIRAI_SHEET_ID');
    expect(result.message).not.toContain('demo-sheet');
  });

  test('with its own variables set it resolves to them, never the demo archive', () => {
    const result = resolveArchiveDestination(ID, loadClient, {
      ...DEMO_ENV,
      GOOGLE_ARCHIVE_TECHMIRAI_SHEET_ID: 'tm-sheet',
      GOOGLE_ARCHIVE_TECHMIRAI_DRIVE_FOLDER_ID: 'tm-audio',
      GOOGLE_ARCHIVE_TECHMIRAI_TRANSCRIPT_FOLDER_ID: 'tm-transcripts',
    });

    expect(result).toEqual({
      ok: true,
      destination: {
        sheetId: 'tm-sheet',
        audioFolderId: 'tm-audio',
        transcriptFolderId: 'tm-transcripts',
      },
    });
  });
});
