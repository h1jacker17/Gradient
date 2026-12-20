import tseslint from "typescript-eslint";
import eslint from "@eslint/js";
export default [
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["**/*.ts", "**/*.tsx"], rules: { "no-control-regex": "off" } },
];
