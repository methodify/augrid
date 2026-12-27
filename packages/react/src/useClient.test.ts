// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** Next.js reads the directive from the published files: it must be their first statement. */
describe("'use client'", () => {
  const dir = fileURLToPath(new URL('.', import.meta.url));
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));

  it.each(files)('leads the compiled %s', (file) => {
    const { outputText } = ts.transpileModule(readFileSync(dir + file, 'utf8'), {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    });
    expect(outputText).toMatch(/^['"]use client['"];/);
  });
});
