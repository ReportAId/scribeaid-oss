# Security Policy

## Reporting a vulnerability

**Do not open a public issue for security problems.**

Report privately to **we@reportaid.ai**, or through
[GitHub private vulnerability reporting](https://github.com/ReportAId/scribeaid-oss/security/advisories/new).

Please include:

- a description of the issue and its impact
- steps to reproduce, or a proof of concept
- affected version or commit
- any suggested mitigation

We aim to acknowledge reports within 5 working days and to agree a disclosure timeline with you.
We will credit reporters in the advisory unless you prefer otherwise.

## Reporting an exposure of clinical data

This project handles health data. If you discover that patient data has been committed to this
repository — recordings, reports, databases, transcripts, or identifiers — treat it as a security
incident and report it through the private channels above rather than opening an issue or a
"remove the file" pull request.

Deleting the file in a later commit does **not** remove it: the content stays reachable in the git
history and in every existing clone and fork. Handling requires rewriting history, invalidating
caches, and assessing whether a GDPR breach notification is required. Report it privately and let
the maintainers coordinate that.

## Scope

In scope: the application code in this repository (`app/`, `backend/`), its container images, and
its default configuration.

Out of scope: vulnerabilities in third-party LLM providers, and any deployment operated by a third
party. If you find an issue in a hosted instance you do not control, report it to whoever runs it.

## Deploying with real patient data

ScribeAId is not a certified medical device and ships with no compliance guarantees. If you deploy
it in a clinical setting you are the data controller and are responsible for your own DPIA, legal
basis, data processing agreements with any LLM provider, retention policy, and access control. See
[docs/privacy.md](docs/privacy.md).
