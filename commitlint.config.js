export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore'],
    ],
    'scope-enum': [
      2,
      'always',
      ['room', 'calculator', 'compass', 'storage', 'auth', 'ui'],
    ],
    'subject-case': [2, 'never', ['upper-case', 'pascal-case', 'start-case']],
    'footer-leading-blank': [2, 'always'],
  },
  parserPreset: {
    parserOpts: {
      // Require issue reference at end: (#N) or (#N, #M, ...)
      issuePrefixes: ['#'],
    },
  },
};
