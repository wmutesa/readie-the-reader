# Third-party licenses

Every library and asset bundled in a WRIDER app, with its license. Check this list before each
release (see docs/ARCHITECTURE.md) and show it in each app's About screen.

## Bundled in the apps (as of M2)

| Package | Version | License | Used by |
|---|---|---|---|
| React, React DOM | 19.3.1 | MIT | all apps |
| React Router | 8.5.0 | MIT | all apps |
| Dexie | 4.4.7 | Apache-2.0 | @wrider/storage |
| Lucide (lucide-react) | 1.61.0 | ISC | @wrider/design |
| Inter (@fontsource/inter) | 5.3.0 | SIL OFL 1.1 | @wrider/design |
| Source Serif 4 (@fontsource/source-serif-4) | 5.3.1 | SIL OFL 1.1 | @wrider/design |
| Caveat (@fontsource/caveat) | 5.3.0 | SIL OFL 1.1 | @wrider/design |
| Microsoft Fluent Emoji (3D avatars and reactions) | 2023 | MIT (notice below) | @wrider/design (`packages/design/avatars/`) |
| kokoro-js | 1.2.1 | Apache-2.0 | @wrider/voice |
| phonemizer (used by kokoro-js) | 1.2.1 | Apache-2.0 wrapper; **contains eSpeak NG, GPL-3.0-or-later** — see issue #85, decide before release | @wrider/voice |
| Transformers.js (@huggingface/transformers) | 3.8.1 | Apache-2.0 | @wrider/voice |
| ONNX Runtime Web (shipped inside Transformers.js) | 1.22 | MIT | @wrider/voice |

## Model files (downloaded once with `npm run voice:models`, served by the app)

| Model | License | Used by |
|---|---|---|
| Kokoro-82M v1.0 (onnx-community/Kokoro-82M-v1.0-ONNX) and its voices | Apache-2.0 | student voices |
| Whisper base.en (onnx-community/whisper-base.en) | MIT | microphone (speech to text) |

## Planned (add the exact version when it's bundled)

| Package | License | Milestone |
|---|---|---|
| ProseMirror | MIT | M3 |
| PDF.js | Apache-2.0 | M4 |
| KaTeX | MIT | M6 |
| MathLive | MIT | M6 |
| Pyodide | MPL-2.0 (changes to its own files must be shared) | later |

## Microsoft Fluent Emoji — MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES
OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Development-only tools (Vite, Vitest, Playwright, ESLint, TypeScript…) are not shipped in the apps.
