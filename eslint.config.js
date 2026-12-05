import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'src/**/*',
      'server.ts',
      'vite.config.ts',
      'eslint.config.js',
      'scripts/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
