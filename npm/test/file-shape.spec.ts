import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// One exported unit per source file, the file named after it in kebab case (ShardPlan -> shard-plan.ts). Helpers the
// file does not export stay beside the one unit that uses them; public-api.ts only re-exports, bin.ts exports nothing.
const source = fileURLToPath(new URL('../src', import.meta.url));

function exportedNames(path: string): string[] {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
  return file.statements.flatMap((statement) => {
    const exported = ts.canHaveModifiers(statement)
      ? (ts.getModifiers(statement) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
      : false;
    if (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) {
      return ['(re-export)'];
    }
    if (!exported) {
      return [];
    }
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.map((declaration) => declaration.name.getText(file));
    }
    const name = (statement as ts.DeclarationStatement).name;
    return name ? [name.getText(file)] : [];
  });
}

const kebab = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

describe('file shape', () => {
  it('has one exported unit per file, named like the file', () => {
    const files = readdirSync(source).filter((name) => name.endsWith('.ts') && name !== 'public-api.ts');
    const problems = files.flatMap((name) => {
      const names = exportedNames(join(source, name));
      if (name === 'bin.ts') {
        return names.length === 0 ? [] : [`bin.ts must export nothing, exports ${names.join(', ')}`];
      }
      if (names.length !== 1) {
        return [`${name} exports ${String(names.length)} units: ${names.join(', ')}`];
      }
      const [unit = ''] = names;
      return basename(name, '.ts') === kebab(unit) ? [] : [`${name} exports ${unit}; name the file ${kebab(unit)}.ts`];
    });
    expect(problems).toEqual([]);
  });

  it('keeps public-api.ts to re-exports', () => {
    const path = join(source, 'public-api.ts');
    const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
    expect(file.statements.every((statement) => ts.isExportDeclaration(statement))).toBe(true);
  });
});
