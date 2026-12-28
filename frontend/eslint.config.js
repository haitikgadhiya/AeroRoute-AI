import globals from "globals";
import react from "eslint-plugin-react";
export default [{
  files: ["src/**/*.{js,jsx}", "tests/*.js", "vite.config.js"],
  languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { react },
  rules: { "no-undef": "error", "no-unused-vars": "error", "react/jsx-uses-vars": "error", "react/jsx-no-undef": "error" }
}];
