type Child = Node | string | false | null | undefined;

/** Crea un elemento. Los textos entran como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((c): c is Node | string => !!c));
  return element;
}

export const button = (text: string, onclick: () => void, className = '') =>
  h('button', { type: 'button', textContent: text, onclick, className });
