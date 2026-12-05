# Contributing to ScribeAId

Thanks for considering a contribution. This document covers the development workflow and, most
importantly, the rules for handling clinical data.

## 🚨 Clinical data: the one rule that matters

ScribeAId processes audio recordings of medical consultations and the reports generated from them.
Under GDPR these are health data (Article 9) — a special category with strict handling
requirements. **This repository must never contain real patient data**, including:

- audio or video recordings of actual consultations
- real or pseudonymised clinical reports, discharge letters, or EHR exports
- application databases (`local_db/`, `*.db`, `*.sqlite`) produced by real usage
- transcripts derived from any of the above
- patient names, fiscal codes, or hospital record identifiers

Pseudonymisation is **not** sufficient. Hashed patient identifiers and redacted documents remain
personal data, and free-text clinical narrative is notoriously re-identifiable.

The `.gitignore` blocks the common cases, but it is a safety net, not a control. Before every
commit, check what you are staging:

```bash
git status
git diff --cached --stat
```

If you need test data, write synthetic fixtures. The existing ones show the pattern: scripted
audio in `app/web/tests/assets/`, and patient identities in `app/web/tests/api/` whose fiscal
codes start with `XXXXXX`: structurally valid, but they cannot belong to anyone.

**If real data does get committed, do not just delete it in a follow-up commit** — it stays in the
history. Report it privately via [SECURITY.md](SECURITY.md) so the history can be rewritten and any
exposure assessed.

## Getting set up

```bash
git clone git@github.com:ReportAId/scribeaid-oss.git
cd scribeaid-oss
cp .env.example .env     # add your OPENAI_API_KEY
make install
make dev
```

`make help` lists every available target.

## Development workflow

1. Branch off `main`: `git checkout -b feat/short-description`
2. Make your change, with tests where behaviour changes
3. Run the checks locally:
   ```bash
   make lint
   make typecheck
   make test
   ```
4. Open a pull request against `main` and fill in the template

### Pull request size

Every pull request must be **coherent** and **small**:

- **One concern per PR.** A bug fix, a refactor and a feature are three PRs, even when they touch
  the same file. Unrelated clean-ups go in their own PR.
- **At most ~200 changed lines of code**, tests included. Lockfiles, generated files, migrations
  produced by a tool and snapshots don't count. If a change is bigger, split it into a series of
  PRs that each stand on their own: each one builds, passes CI and leaves `main` working. Preparatory
  refactors land first, and new code may sit behind a disabled default until the last PR enables it.
- **Say how a series fits together.** When a task spans several PRs, list the planned steps in the
  first one and link back to it from the others.

Small PRs get reviewed properly and merged quickly; large ones get skimmed. A PR that exceeds the
limit without a clear reason will be asked to split.

## Code style

Formatting is automated; run `make format` rather than hand-aligning. TypeScript is checked with
`tsc --noEmit` and linted with ESLint. Match the conventions of the file you are editing: naming,
comment density, and error-handling idiom should look consistent with the code around them.

Architecture note: the web and desktop builds share the frontend, and platform-specific behaviour
lives behind the service classes in `app/shared/`. If you are adding a capability that differs
between browser and Electron, extend those services rather than branching on the platform in
component code.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(web): add pause control to the recorder
fix(backend): handle empty transcription chunks
docs: clarify the backend env vars
```

## Using AI tools

AI assistance is welcome here. Much of this codebase was written with it, so it would be odd to
ask contributors not to. Use whatever tools help you: no disclosure required, no special label on
your pull request, no separate review queue.

Three conditions, none of them about the tool:

**You are the author.** Whatever produced the diff, you are the one submitting it — you need to
understand it, be able to explain why it works, and stand behind it in review. "That's what the
model gave me" is not an answer to a review comment. If you cannot defend a change, do not open
the pull request.

**The bar does not move.** Tests, lint, typecheck and the conventions of the surrounding code
apply exactly as they do to anything hand-written. Volume is not contribution: a large generated
diff whose author cannot engage with the review will be closed.

**Never put clinical data into an AI tool.** This is the one hard rule, and it is the reason this
section exists. Pasting a real transcript, report, or recording into a chatbot or coding assistant
discloses health data to a third party, whatever the tool's retention settings say. It is the same
rule as the one [at the top of this document](#-clinical-data-the-one-rule-that-matters), applied
to a channel that is easy to forget. Use the synthetic fixtures.

On provenance: models can reproduce code they were trained on. If you recognise output as
something you have seen in another project, check its licence before submitting it. The grant in
[Licensing of contributions](#licensing-of-contributions) is something you make as the submitter,
so it needs to be yours to make.

## Reporting bugs

Open an issue using the bug report template. Include the version, platform, and reproduction
steps — and **redact any clinical content** from logs and screenshots before attaching them.

## Security issues

Do not open a public issue. See [SECURITY.md](SECURITY.md).

## Licensing of contributions

ScribeAId is licensed under [AGPL-3.0](LICENSE). By opening a pull request you confirm that you wrote the
contribution or otherwise have the right to submit it, and you grant the maintainers a perpetual,
irrevocable, sublicensable licence to use it — including the right to distribute it under
different terms in future releases.

There is no form to sign and no bot to click through. If your employer owns your work, get their
sign-off before contributing.
