import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules'

export default [
  {
    ignores: ['dist/**/*', '.next/**/*', 'node_modules/**/*', 'lib/lua/vendor/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
]
