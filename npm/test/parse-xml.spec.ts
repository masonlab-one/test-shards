import { describe, expect, it } from 'vitest';
import { parseXml } from '../src/parse-xml.js';
import type { XmlElement } from '../src/xml-element.js';

const shape = (element: XmlElement): unknown => ({
  name: element.name,
  attributes: Object.fromEntries(element.attributes),
  children: element.children.map(shape),
});

describe('parseXml', () => {
  it('reads elements and attributes, dropping prefixes, text, comments, CDATA and declarations', () => {
    const root = parseXml(
      `\uFEFF<?xml version="1.0"?>
<!DOCTYPE testsuites [ <!ENTITY boom "boom"> ]>
<!-- <testsuite name="commented"/> -->
<r:testsuites xmlns:r="urn:x" name='quoted "name"'>
  <testsuite name="a &amp; b &lt;&#65;&#x42;&gt;" time = "1.5">
    <testcase name="one"><system-out><![CDATA[<testcase name="inside"/>]]></system-out></testcase>
    text <testcase name="two"/>
  </testsuite>
</r:testsuites>
trailing`.replace('\uFEFF', ''),
      'r.xml',
    );

    expect(shape(root)).toEqual({
      name: 'testsuites',
      attributes: { r: 'urn:x', name: 'quoted "name"' },
      children: [
        {
          name: 'testsuite',
          attributes: { name: 'a & b <AB>', time: '1.5' },
          children: [
            {
              name: 'testcase',
              attributes: { name: 'one' },
              children: [{ name: 'system-out', attributes: {}, children: [] }],
            },
            { name: 'testcase', attributes: { name: 'two' }, children: [] },
          ],
        },
      ],
    });
  });

  it.each([
    ['<a><b></a>', 'unexpected </a>.'],
    ['<a>', '<a> is not closed.'],
    ['', 'no root element.'],
    ['<a x=1/>', 'malformed tag at offset 2.'],
    ['<a x="&boom;"/>', 'unknown entity &boom;.'],
    ['<!-- open', "'-->' expected."],
  ])('rejects %j', (text, message) => {
    expect(() => parseXml(text, 'r.xml')).toThrow(`r.xml: not valid XML: ${message}`);
  });
});
