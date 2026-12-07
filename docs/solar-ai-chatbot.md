# Standalone Solar AI Chatbot

## Scope
Separate sidebar route /ai-chatbot (Admin) or /manager/ai-chatbot (Manager). Inspired by Nivaas conversations and memory, adapted to solar enquiries. All conversations are staff-created simulations. No WhatsApp receiving/sending, live customer widget, lead edits, survey bookings, notifications or existing automation hooks are connected. The old internal assistant remains disabled.

## Setup
Admin opens Controls & usage, saves a separate Gemini API key and model, chooses a daily request limit (1-500), and enables the standalone playground. The API key is AES-GCM encrypted using company-specific context and never returned by the API. No existing credentials are automatically inherited; an authorized Admin may configure a Gemini key explicitly. AiSensy/Meta credentials remain separate. Defaults are off and no key; deployment makes no model calls.

Add Company knowledge entries containing approved company facts: products, service areas, pricing rules, warranty, subsidy information and FAQs. Up to 30 entries, 4000 characters each, 30000 total. Paste document text; file uploads/PDF extraction are not part of this version. Company instructions guide tone, not tool permissions.

## Conversations and memory
Create a named test conversation; messages as Customer simulate enquiries. Staff replies and Take over pause AI. Resume AI explicitly. Off disables AI replies; Always replies to new customer messages while the playground is open; Away waits the configured 2/5/10/15/30 minutes while the page is open, or staff can Generate reply now. This is not an unattended background/WhatsApp service.

Full message history is stored; responses use the latest 24 messages, cumulative summary and saved structured facts. Memory includes name, location, electricity bill, property/roof, solar capacity, budget, timeline, survey preference and pending questions. Empty AI values do not erase saved facts; staff can edit memory. Summaries are AI-generated and should be reviewed. History uses 50-message cursor pages. The conversation list shows the latest 100; no cross-company search is available.

Admin can view company playground conversations; Managers can only access their own. Sales/portal roles are denied. Company knowledge and provider controls are Admin-only writes. Every endpoint verifies active role and authenticated tenant. Simulation records are stored only in solar_ai_* tables, with no lead_id or business foreign keys, and cannot block lead deletion.

## Reliability and cost
Durable message request IDs prevent duplicate messages. Session revisions and reply claims discard stale AI output after staff replies, memory/mode edits or settings changes. A fresh user-role check runs before saving AI output. At most one active generation per tenant and four globally; provider timeout 20s, no background generation and no hidden model retries. Daily request attempts, including failures, are capped per company, counted at midnight IST. Actual token counts are recorded when the provider returns them; this is not a money/billing cap. Errors remain confined to the new workspace.

## Validation
9 focused chatbot/AiSensy unit checks; 22 disposable MySQL checks with mocked AI (tenant/actor isolation, encryption context, cumulative memory, message idempotency, staff takeover races, history paging, quota enforcement and unchanged lead sentinel). Browser checks at 390px and 1440px verify the new screen, memory, takeover, knowledge, secret masking, and no chatbot calls while on Leads. Production build passes. No production customer messages or business writes are used for QA. Real Gemini verification also passed with gemini-3.5-flash-lite: two direct replies validated fact extraction and recall; two further calls through saved conversations in a disposable database validated persistent memory and token accounting. No production chats were created by these tests. Company-specific answer quality still depends on approved Company knowledge.

Provider contract: https://ai.google.dev/gemini-api/docs/structured-output
