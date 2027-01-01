# Engineering standards

These apply to everyone who writes or reviews code here, including coding agents. Authors check their own diff against this page before opening a PR; reviewers check it again.

The list is a minimum. Raise anything else a staff engineer would object to, even if it isn't written here.

## Before writing code

- Search the whole repo for an existing helper, hook, constant, type or component. Reuse it, or extend it if it nearly fits.
- Read how neighbouring files solve the same problem and follow them.
- Put shared code where every user of it can reach it: `lib/` inside an app, or a package when two apps need it.

## What every change must meet

1. **Correctness:** edge cases, races, time zones (the ministry runs on Lagos time), and money held in kobo as integers.
2. **Security and privacy:** authorisation on every admin route, validated input, no leaked personal data, no secrets in code or logs, limits on public endpoints.
3. **Failure handling:** error, empty and loading states; timeouts on outside calls; logs that help find the cause.
4. **Tests:** they fail if the code breaks, and cover the risky paths. Keep them light for static content.
5. **Data:** constraints and indexes in the schema, and migrations that are safe on existing rows.
6. **Performance:** no N+1 or unlimited queries, no needless re-renders, no large dependency for a small job.
7. **UI:** accessible, works at phone width and in light and dark, matches the approved design.
8. **Simplicity:** no dead code, no abstraction without a second use, no long functions or deep nesting, no loose types or casts. Comments explain why, not what.
9. **Structure:**
   - **Reuse:** no copies of code that exists elsewhere, or twice in the same PR.
   - **Names:** a name says what the thing is or does without reading its body.
   - **File shape:** one responsibility per file. Split files that mix data loading, filters, table columns and layout. Judge by responsibility, not line count.
   - **Consistency:** the same problem is solved the same way throughout the app.
10. **Fit:** the change matches what was asked, deviations are listed in the PR, and docs and `.env.example` files are up to date.

## Reviewing

- Clear failures of any point above block the merge, including names and duplicated code.
- For each new helper, constant or hook, search for an existing one and say what you searched for.
- Say what you checked and what you didn't.
- If you find older copies outside the PR, note them for a follow-up instead of growing the PR.
