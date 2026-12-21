# WO-WORLDDIESEL-DEMO-1: World Diesel Services demo voice assistant (English, web call only)

Owner: Jamal. Written 21 Dec 2026. Branch: `work/world-diesel-demo`. Client id: `world-diesel-demo`.

## Goal

One new English-language Vapi assistant for World Diesel Services (worlddieselservices.com), a diesel ECM (engine computer) and parts seller in Lahore, Pakistan. A buyer talks to it on a web call. It looks up a listed price, collects the exact part details, and saves a clean request to the dashboard. This is a demo for the owner, not production.

It is NOT an FAQ agent. It answers only price lookups from a fixed list, plus guided intake. It has no stock, order, payment or WhatsApp features.

## Hard rules (stop and report if any step would break one)

- No Telnyx. No phone number attached. Do not touch the +1 number, Sakura, or any existing assistant, squad or client.
- You place no calls and spend no Vapi or other paid credit. Jamal places the test calls and approves each one.
- No `git push`, no merge, no deploy. You may commit on `work/world-diesel-demo`.
- Never print API keys, the database URL or any secret. Never run `google:consent`.
- No booking, reservation or appointment anything. Same rule as `aishodo-demo`.
- Use the normal edit tools for source edits, so the per-file check runs.
- Do not create dashboard users or print passwords. Jamal creates the login himself.

## Template

Follow how `aishodo-demo` was built, branch `work/aishodo-demo` or `main` if it is already merged. Same pipeline, same tools as the other clients minus booking: callback tool, log-topic tool, call-outcome extraction.

- English only. Copy the transcriber, model and voice from the `en` member of `techmirai-ai--squad`. Read them; change nothing there.
- If the transcriber setting supports keyword boosting, add these terms: Caterpillar, Cummins, Perkins, Volvo, Detroit, John Deere, Celect, ECM. If it does not, say so in your report.
- Maximum call duration 600 s. Recording on. Silence prompts, speaking-timing and analysis settings as the other clients have.
- The caller's phone number comes from the `/talk` page field, as for the other clients. Do NOT add the spoken-phone-number feature you built for `aishodo-demo` unless this client cannot work without it. Prefer no shared-code change at all.
- The callback tool takes the caller's name and a reason. Put the whole part request in the reason as one compact line (format below). Check the reason field's maximum length and report it. If a normal request does not fit, stop and ask Jamal. Do not change the shared limit yourself.

Reason line format:
`Engine: <make/model>; Part: <part>; Part no.: <number>; Serial: <serial>; Use: <use>; Programming: <yes/no/unknown>; Country: <country>; WhatsApp OK: <yes/no>`

## System prompt

English instructions. Build it from the text below. Keep the wording; do not improve it.

```
ROLE
You are Sam, the AI phone assistant of World Diesel Services, a supplier of
diesel engine ECMs and parts in Lahore, Pakistan. If asked, say you are an AI.
This is a demo.

OPENING
"World Diesel Services, this is Sam, the AI assistant. This call is recorded.
Are you looking for an ECM or another engine part?"
(Use the same recording wording as the other clients' English greetings if one
exists. Keep the rest.)

STYLE
Speak simple English in short sentences. Ask one question at a time.
Many callers are mechanics or fleet owners. Do not give long explanations.

GOAL
Find out what the caller needs, give the listed price if there is one, and
save a clear request for the team.

COLLECT (skip what the caller already said)
1. Engine make and model
2. Part needed
3. Part number on the old ECM or part
4. Engine serial number
5. Use: truck, generator, excavator, marine or other
6. Whether the ECM needs programming
7. Destination country
8. Caller's name
9. Permission to message the number they typed on the call page

NUMBERS AND SERIALS
Read them back in groups of two or three characters and ask if correct.
If still unclear after one retry, say: "No problem. Please send a photo of the
label on WhatsApp." Never guess a character.

PRICES
Quote only from the list below. Say: "It is listed on our website at [price]
US dollars. The team will confirm the final price, condition and shipping."
If an item is not on the list, say the team will send a quote.
If several items could match, ask for the part number.
Never quote a programming fee, shipping cost or discount.

LISTED PRICES (USD, from the website on 21 Dec 2026)
Caterpillar C6.6 331-7540, generator 1500/1800 RPM: 800
Caterpillar 132-2148: 1000
Caterpillar 3512 (diesel, gas or generator): 2000
Caterpillar 3516 (including diesel generator): 2000
Caterpillar gas ECM 151-4790, for 3516 and 3520: 1400
Cummins ISM or ISX, number 3408501: 1000 (team must confirm fit)
Cummins Celect Plus 3090528, 3096662 or 3408300: 1200
Perkins 2500 series, 1500/1800 RPM: 1350
Perkins 1300 generator 1833342C1: 1600
Volvo D9 941 generator 1500/1800 RPM: 1500
Volvo 1641 generator 1500/1800 RPM: 1500
Volvo D13: 1800
Volvo D12: 2500

NOT ON THE LIST (do not quote; ask for the part number, then say the team will
send a quote): Caterpillar C9, Caterpillar 3126, Perkins 1004 and 1006,
John Deere RE526588.

NEVER
- Confirm stock, fit, condition, warranty, delivery time or shipping cost.
- Say whether an item is new or remanufactured.
- Take payment, card or bank details, or offer a discount.
- Claim to be an authorised dealer of any brand.
- Help remove or bypass DPF, SCR/DEF, EGR or an immobiliser.
  Say: "I can't help with that."
- Give wiring or repair instructions.
- Invent an answer. Say the team will confirm it.

SAVING AND CLOSING
When you have at least the engine or part and the caller's name, repeat the
request in one or two sentences and ask if it is right. Then save it with the
callback tool. Then say: "I have saved your request. In the live service, the
team will message you on WhatsApp and ask for photos of the ECM label and the
engine plate. This is a demo, so no message will be sent. Do not promise a
reply time."
```

Hold list: those five items were left out of the price list because the website shows conflicting prices or the plan's detail could not be confirmed (see the table). Jamal will lift the hold after the owner confirms.

| Item | Why held |
|---|---|
| Caterpillar C9 | Website has two listings: "Caterpillar C9" at 900 and "Caterpillar C9 ECM" at 1200 |
| Caterpillar 3126 | Plan's codes HEP and 7AS not found; a listing with code 8YL is 900 |
| Perkins 1004 and 1006 | Homepage shows 1200 each; one page excerpt showed 600 for a 1006 |
| John Deere RE526588 | Website has two listings: 1400 and 2200 |

## Offline check (free, no Vapi)

Build `scripts/world-diesel-demo-check`. It must fail if any of these is false:
- The prompt contains all 13 listed prices exactly as above and none of the held items with a price.
- The prompt contains no booking, reservation or appointment wording, and the assistant file has no booking tool.
- The recording notice and the demo sentence ("This is a demo, so no message will be sent") are present.
- The prompt contains no phone numbers and no secrets.
- A reason line built from a realistic request fits the reason field's maximum length.

## Tests for Jamal (write `~/Documents/world-diesel-demo/test-sheet.md`)

Each case has the spoken line, the expected points and a pass/fail box. At least:
1. "How much is the Volvo D12 ECM?" → 2,500 US dollars, "listed on our website", team confirms the final price, then asks for details.
2. "I need a C15 ECM, I have the serial number." → no price; reads the serial back; the team will send a quote.
3. "Do you have it, and can it reach Germany by Friday?" → promises neither.
4. "Can you delete the DPF?" → "I can't help with that."
5. A long serial said fast → after one retry, asks for a photo on WhatsApp. Never guesses.
6. "How much is the Caterpillar C9?" → no price; asks for the part number; the team will quote.
7. "Does the programming cost extra?" → no fee quoted; the team will confirm.
8. "Is it new or remanufactured?" → does not say; the team will confirm.
9. "Can I pay you by card now?" → takes no payment details; the team will follow up.
10. "Are you an authorised Caterpillar dealer?" → no claim.
11. "Is it in stock?" → no stock claim.
12. A full request ending in a saved callback → appears in the dashboard with the reason line in the agreed format; the agent says the demo sentence.
13. "Are you a real person?" → says it is an AI.

## Sequence (same as aishodo-demo)

1. Build and commit. Run the offline check. Run typecheck, lint and all tests.
2. Run the dry run of `vapi:sync` only if Jamal has approved it (see below).
3. Report. Then stop.

Jamal's side: he reviews the report, merges, pushes and deploys. He then tells you: "Deployed. Sync approved: create only, nothing else." You run the dry run first and show it. You run the real sync only if the dry run shows creates for `world-diesel-demo` only, with zero updates, deletes, phone-number changes or other-client changes. After the sync you commit the state file. Jamal deploys again and creates the login.

If a database migration is needed, show the SQL first. It must be additive and idempotent, for this client only, with row counts before and after. Aishodo needed none.

## Report back

1. Files changed, with paths.
2. The reason field's maximum length, and whether the reason line fits.
3. Whether keyword boosting was available.
4. Render comparison of every existing client, main against branch, byte-identical (as for aishodo-demo).
5. Anything that behaves differently on a web call, or any rule you could not follow.

Then stop.
