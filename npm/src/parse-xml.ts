import { TestShardsError } from './test-shards-error.js';
import type { XmlElement } from './xml-element.js';

interface OpenElement {
  readonly name: string;
  readonly qualifiedName: string;
  readonly attributes: Map<string, string>;
  readonly children: XmlElement[];
}

const entities: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Reads the elements and attributes of an XML document, enough for test reports. Comments, processing instructions,
 * CDATA, text and anything after the root element are skipped. Only the five predefined entities and character references are expanded, and a
 * document type declaration is skipped, so no entity can expand or reach outside the file.
 *
 * @throws {@link TestShardsError} when the document is not well-formed.
 */
export function parseXml(text: string, source: string): XmlElement {
  const fail = (message: string): never => {
    throw new TestShardsError(`${source}: not valid XML: ${message}`);
  };
  const stack: OpenElement[] = [];
  let root: XmlElement | undefined;
  let position = 0;
  const close = (element: OpenElement): void => {
    const done: XmlElement = { name: element.name, attributes: element.attributes, children: element.children };
    const parent = stack.at(-1);
    if (parent === undefined) {
      root = done;
    } else {
      parent.children.push(done);
    }
  };
  for (;;) {
    const start = text.indexOf('<', position);
    if (start < 0) {
      break;
    }
    if (text.startsWith('<!--', start)) {
      position = skipTo(text, '-->', start, fail);
    } else if (text.startsWith('<![CDATA[', start)) {
      position = skipTo(text, ']]>', start, fail);
    } else if (text.startsWith('<?', start)) {
      position = skipTo(text, '?>', start, fail);
    } else if (text.startsWith('<!', start)) {
      position = skipDeclaration(text, start, fail);
    } else if (text.startsWith('</', start)) {
      const end = skipTo(text, '>', start, fail);
      const name = text.slice(start + 2, end - 1).trim();
      const open = stack.pop();
      if (open?.qualifiedName !== name) {
        fail(`unexpected </${name}>.`);
      } else {
        close(open);
      }
      position = end;
    } else {
      const tag = /^<([A-Za-z_][\w.:-]*)/.exec(text.slice(start, start + 256));
      if (tag?.[1] === undefined) {
        fail(`unexpected '<' at offset ${String(start)}.`);
        break;
      }
      const qualifiedName = tag[1];
      const { attributes, end, selfClosing } = readAttributes(text, start + tag[0].length, fail);
      const element: OpenElement = {
        name: qualifiedName.slice(qualifiedName.indexOf(':') + 1),
        qualifiedName,
        attributes,
        children: [],
      };
      if (selfClosing) {
        close(element);
      } else {
        stack.push(element);
      }
      position = end;
    }
    if (root !== undefined && stack.length === 0) {
      break;
    }
  }
  if (stack.length > 0) {
    fail(`<${stack.at(-1)?.qualifiedName ?? ''}> is not closed.`);
  }
  return root ?? fail('no root element.');
}

function skipTo(text: string, terminator: string, from: number, fail: (message: string) => never): number {
  const end = text.indexOf(terminator, from);
  return end < 0 ? fail(`'${terminator}' expected.`) : end + terminator.length;
}

/** Skips `<!DOCTYPE ...>`, including an internal subset in square brackets. */
function skipDeclaration(text: string, from: number, fail: (message: string) => never): number {
  let depth = 0;
  for (let index = from + 2; index < text.length; index++) {
    const char = text[index];
    if (char === '[') {
      depth++;
    } else if (char === ']') {
      depth--;
    } else if (char === '>' && depth <= 0) {
      return index + 1;
    }
  }
  return fail("'>' expected.");
}

function readAttributes(
  text: string,
  from: number,
  fail: (message: string) => never,
): { attributes: Map<string, string>; end: number; selfClosing: boolean } {
  const attributes = new Map<string, string>();
  const pattern = /\s*(?:([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')|(\/?>))/y;
  pattern.lastIndex = from;
  for (;;) {
    const match = pattern.exec(text);
    if (match === null) {
      return fail(`malformed tag at offset ${String(from)}.`);
    }
    if (match[4] !== undefined) {
      return { attributes, end: pattern.lastIndex, selfClosing: match[4] === '/>' };
    }
    const qualifiedName = match[1] ?? '';
    const name = qualifiedName.slice(qualifiedName.indexOf(':') + 1);
    attributes.set(name, decode(match[2] ?? match[3] ?? '', fail));
  }
}

function decode(value: string, fail: (message: string) => never): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (_, entity: string) => {
    if (entity.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    }
    return entities[entity] ?? fail(`unknown entity &${entity};.`);
  });
}
