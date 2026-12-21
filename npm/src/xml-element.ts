/** An element of an XML document: its local name (prefix dropped), attributes and child elements. Text is dropped. */
export interface XmlElement {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: readonly XmlElement[];
}
