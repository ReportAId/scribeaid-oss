# Privacy and regulatory notes

This document is engineering guidance, not legal advice. If you deploy ScribeAId with real patient
data, involve your DPO and legal counsel.

## What ScribeAId processes

| Data | Where it goes |
| --- | --- |
| Audio of the consultation | Captured in the client, streamed to the backend, forwarded to the transcription model |
| Transcript | Produced by the provider, held by the backend, returned to the client |
| Generated report | Produced by the provider, stored in PostgreSQL (or in the browser in demo mode) |
| Patient identifiers | Entered by the clinician, stored in PostgreSQL (or in the browser in demo mode) |

Under GDPR all of the above is health data under Article 9 — a special category requiring an
explicit legal basis, not merely legitimate interest.

## Consequences you should plan for

**The LLM provider is a processor.** Audio and clinical narrative leave your infrastructure and
reach a third party. You need a data processing agreement with them, a lawful transfer mechanism if
they process outside the EEA, and confirmation that your data is excluded from model training. The
defaults in `.env.example` point at OpenAI; substituting a self-hosted or EU-resident model is the
main lever if that transfer is unacceptable in your setting.

**Pseudonymisation is not anonymisation.** Hashing a patient identifier does not make a record
anonymous — free-text clinical narrative is re-identifiable from dates, rare conditions, and
care pathways. Pseudonymised records remain personal data and stay fully in scope of GDPR.

**Where data is stored.** In production patients, visits and reports live in PostgreSQL, which
needs backups, encryption at rest and a retention policy. The browser keeps only caches and the
audio backup of an unfinished visit, cleared on logout. In demo mode (`DATA_STORAGE=local`)
everything stays in the browser: do not use it with real patients. A doctor can delete all their
data from Impostazioni → "Elimina tutti i dati".

**Recordings are the highest-risk asset.** Voice is biometric-adjacent, is hard to redact, and is
easy to copy by accident. Decide explicitly how long you retain audio after the report is signed,
and prefer deleting it as early as your clinical governance allows.

## Regulatory status

ScribeAId has no CE mark and is not certified under
[EU MDR 2017/745](https://eur-lex.europa.eu/eli/reg/2017/745/oj). Clinical documentation software
can fall within the medical device definition depending on its intended purpose — in particular if
it is presented as supporting diagnosis or treatment decisions rather than as a documentation aid.
If you intend to place it on the market or put it into service as a device, that is a regulatory
project of its own; the licence's warranty disclaimer does not shift that responsibility.

The clinician must review and approve every generated report before it is used. Keeping a human in
the loop is a design constraint of this project, not a configuration option.

## Rules for this repository

Never commit real recordings, reports, databases, transcripts, or identifiers. `.gitignore` blocks
the common cases but it is a safety net, not a control — see
[CONTRIBUTING.md](../CONTRIBUTING.md) for the full rule and
[SECURITY.md](../SECURITY.md) for what to do if it happens anyway.
