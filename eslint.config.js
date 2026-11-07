// ESLint config. Besides the usual checks, it enforces the dependency rules
// from docs/ARCHITECTURE.md with `no-restricted-imports`, one block per workspace.
import { readdirSync } from "node:fs";
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const dirs = (parent) =>
  readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

const packages = dirs("packages");
const tools = packages.filter((p) => p.startsWith("tool-"));

// Third-party libraries that only their wrapper package may import.
const wrapped = {
  editor: ["prosemirror-*", "prosemirror-*/**"],
  pdf: ["pdfjs-dist", "pdfjs-dist/**"],
  math: ["katex", "katex/**", "mathlive", "mathlive/**"],
  compute: ["pyodide", "pyodide/**"],
  voice: [
    "kokoro-js",
    "kokoro-js/**",
    "@huggingface/transformers",
    "@huggingface/transformers/**",
    "onnxruntime-web",
    "onnxruntime-web/**",
  ],
  storage: ["dexie", "dexie/**"],
};

// AI provider SDKs: only server/ may talk to model providers.
const providerSdks = [
  "@anthropic-ai/*",
  "openai",
  "openai/**",
  "@google/genai",
  "@google/generative-ai",
  "ollama",
  "ollama/**",
  "@openrouter/*",
];

// Relative imports that reach into another workspace (use @readie/* names instead).
const crossWorkspaceRelative = ["**/packages/**", "**/apps/**", "**/server/**", "**/tool-*/**"];

/** @param {string} owner wrapper package name, or null */
function wrappedLibraryRules(owner) {
  return Object.entries(wrapped)
    .filter(([pkg]) => pkg !== owner)
    .map(([pkg, group]) => ({
      group,
      message: `Wrap this library: import it only inside @readie/${pkg}, then import @readie/${pkg}.`,
    }));
}

function restrictions({ owner = null, forbidTools = [], forbidApps = true, allowSdks = false }) {
  const patterns = [...wrappedLibraryRules(owner)];
  if (forbidTools.length > 0) {
    patterns.push({
      group: forbidTools.map((t) => `@readie/${t}`),
      message: "Tool packages never import each other or are imported by shared packages (ARCHITECTURE.md).",
    });
  }
  if (forbidApps) {
    patterns.push({ group: ["@readie/app-*"], message: "Nothing imports an app; apps are thin shells." });
  }
  if (!allowSdks) {
    patterns.push({ group: providerSdks, message: "AI providers are called only from server/." });
  }
  patterns.push({
    group: crossWorkspaceRelative,
    message: "Don't reach into another workspace with a relative path; import its @readie/* name.",
  });
  return ["error", { patterns }];
}

const boundaryBlocks = [
  ...packages.map((pkg) => ({
    files: [`packages/${pkg}/**/*.{ts,tsx}`],
    rules: {
      "no-restricted-imports": restrictions({
        owner: pkg,
        // tool-* can't import other tool-*; shared packages can't import any tool-*.
        forbidTools: pkg.startsWith("tool-") ? tools.filter((t) => t !== pkg) : tools,
      }),
    },
  })),
  {
    files: ["apps/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": restrictions({}) },
  },
  {
    files: ["server/**/*.ts"],
    rules: { "no-restricted-imports": restrictions({ forbidTools: tools, allowSdks: true }) },
  },
];

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "playwright-report/**",
      "test-results/**",
      ".wrangler/**",
      // Copied from pdfjs-dist at build time (scripts/copy-pdf-assets.mjs).
      "apps/reader/public/pdfjs/**",
      // Rust build output of the desktop app.
      "apps/desktop/src-tauri/target/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ["**/*.{js,mjs}"],
    languageOptions: { globals: globals.node },
  },
  {
    // The home page's scripts run in the browser.
    files: ["site/*.js"],
    languageOptions: { globals: globals.browser },
  },
  ...boundaryBlocks,
);
