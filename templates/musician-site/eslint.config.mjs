import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  globalIgnores([".next/**", "node_modules/**", "dist/**", "next-env.d.ts"]),
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Our <Image> wrapper derives alt from the ImageMetadata it receives;
      // it doesn't take a separate alt prop. Don't apply Next's alt-text
      // rule to custom components named "Image" in this codebase.
      "jsx-a11y/alt-text": ["warn", { img: ["img"] }],
    },
  },
]);
