import next from "@next/eslint-plugin-next"
import hooks from "eslint-plugin-react-hooks"
import { defineConfig, globalIgnores } from "eslint/config"
import typescript from "typescript-eslint"

export default defineConfig([
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/generated/**"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [typescript.configs.recommended, hooks.configs.flat.recommended, next.configs["core-web-vitals"]],
    rules: {
      // Posters are served directly by the documented TMDB image CDN.
      "@next/next/no-img-element": "off",
    },
  },
])
