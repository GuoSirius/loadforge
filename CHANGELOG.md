# Changelog

## [v1.0.0] - 2026-07-29

### Features
- spoof-ip: add application-layer client-IP randomization (default pool) ([4c960d7](https://github.com/GuoSirius/loadforge/commit/4c960d7))
### Documentation
- update ([4270cbd](https://github.com/GuoSirius/loadforge/commit/4270cbd))

## [v0.1.3] - 2026-07-29

### Features
- changelog: group entries by Conventional Commit type with short hash links ([7693a58](https://github.com/GuoSirius/loadforge/commit/7693a58))
### Bug Fixes
- release: push to all configured remotes so origin and github stay in sync ([2f42e01](https://github.com/GuoSirius/loadforge/commit/2f42e01))
### Documentation
- update ([a353186](https://github.com/GuoSirius/loadforge/commit/a353186))

## [v0.1.2] - 2026-07-29

- push to GitHub only; let CI build, draft release, and publish to npm
- update

## [v0.1.1] - 2026-07-28

- point all repository addresses to GitHub
- one-click interactive release script (npm run release)
- automated changelog generation + code review gate wired into CI/release
- add ESM/CJS dual package support (library API + build scripts)
- loadforge — pre-launch load/stress self-test toolkit
- full release notes on first release and avoid double npm publish
- append entries incrementally instead of overwriting
- stop release hang by feeding stdin through a pipe
- guard null stdout in git() helper to fix release crash
- add md
- record v0.1.0 feature enhancements in CHANGELOG
- ignore .workbuddy assistant memory directory
- enforce Conventional Commits and fix package scripts

## [v0.1.0] - 2026-07-28

- one-click interactive release script (npm run release)
- automated changelog generation + code review gate wired into CI/release
- add ESM/CJS dual package support (library API + build scripts)
- loadforge — pre-launch load/stress self-test toolkit
