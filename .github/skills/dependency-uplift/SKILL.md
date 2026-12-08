---
name: dependency-uplift
description: Safely update project dependencies toward current stable releases, resolve audit findings where compatible, and validate the application.
---

# Dependency uplift

Use this skill when asked to update dependencies, review outdated packages, or reduce npm audit findings without breaking the project.

## 1. Establish the baseline

- Read `package.json`, the lockfile, project runtime versions (including Dockerfiles and CI), package-manager configuration, and relevant test/build/lint scripts.
- Inspect `git status` and the existing diffs before editing. Preserve unrelated or pre-existing work; never reset or overwrite it.
- Run `npm outdated --json` and `npm audit` and record their results as the before-state.
- Identify direct dependencies, vulnerable transitive paths, peer constraints, and whether a reported fix is a downgrade or major-version change.

## 2. Choose updates deliberately

- Update patch and minor releases within declared ranges with `npm update`, then review the lockfile changes.
- For dependencies whose `wanted` version is already current but whose `latest` is a newer major, check the release notes, `engines`, peer dependencies, and compatibility with the project's runtime and adjacent packages before changing the manifest.
- Prefer the latest stable versions that the project can support. Upgrade related packages together when their peer ranges require it, and do so in small, reviewable groups.
- Use `npm audit fix` for compatible security fixes. Do not use `npm audit fix --force` as a shortcut; it can introduce breaking upgrades or downgrades.
- Consider a narrow npm `overrides` entry for a vulnerable transitive dependency only after checking its supported range, module format, API use, and runtime compatibility. Add a short explanation beside the overrides in `package.json` using a JSON-compatible field if needed.
- Do not force an override solely to make the audit count smaller. If the parent package consumes an incompatible API or module format, leave it unchanged and explain the blocker.
- Do not approve blocked install scripts automatically. Determine whether the package and script are required before changing script permissions.

## 3. Validate each coherent update

- Reinstall from the updated lockfile (`npm install`, or `npm ci` when checking reproducibility).
- Run the affected tests first, then the full test suite, production build, and linter using the project's scripts.
- Exercise runtime integrations for changed dependencies when tests/build alone cannot verify them (for example, storage signing or image processing).
- Re-run `npm outdated`, `npm audit`, and `npm ls --depth=0`; compare with the baseline and investigate invalid peer dependencies or unexpected downgrades.
- Run `git diff --check` and inspect the complete manifest and lockfile diffs. Confirm that only intended dependency files changed.

## 4. Report clearly

Summarize updated packages, validation results, the remaining audit findings, and any packages deferred with the concrete compatibility reason. Do not claim vulnerabilities are fixed unless the final audit confirms it.
