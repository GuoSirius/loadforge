// Commit message convention for this repo.
//
// Enforcement is done by the self-contained `.githooks/commit-msg` hook
// (no dependency required). This config documents the same rules and can be
// used by CI tooling (e.g. `commitlint` with `@commitlint/cli` installed).
export default {
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat', 'fix', 'perf', 'docs', 'style', 'refactor', 'test',
        'build', 'ci', 'chore', 'revert'
      ]
    ],
    'header-max-length': [2, 'always', 100]
  }
};
