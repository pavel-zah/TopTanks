// DOM-хелперы UI-kit мета-меню: создание элементов, очистка, форматирование чисел.

/** Допустимый ребёнок для el(): узел, примитив или вложенный список. */
export type DomChild = Node | string | number | null | undefined | false;

/** Пропсы фабрики el(). */
export interface ElementProps {
  className?: string;
  text?: string | number;
  html?: string;
  attrs?: Readonly<Record<string, string | number | boolean | null | undefined>>;
  dataset?: Readonly<Record<string, string | undefined>>;
  style?: Readonly<Record<string, string>>;
  onClick?: (event: MouseEvent) => void;
}

function isDomChildArray(value: DomChild | readonly DomChild[]): value is readonly DomChild[] {
  return Array.isArray(value);
}

// camelCase -> kebab-case для style.setProperty(); custom properties (--x) не трогаем.
function toCssPropertyName(key: string): string {
  if (key.startsWith('--')) {
    return key;
  }
  return key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

function appendChild(parent: Node, child: DomChild | readonly DomChild[]): void {
  if (child === null || child === undefined || child === false || child === '') {
    return;
  }
  if (isDomChildArray(child)) {
    for (const item of child) {
      appendChild(parent, item);
    }
    return;
  }
  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }
  parent.appendChild(document.createTextNode(String(child)));
}

/**
 * Создаёт HTML-элемент с типизированным тегом и удобными пропсами.
 * Поддерживает className, text, html, attrs, dataset, style (camelCase или kebab-case) и onClick.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: ElementProps | null,
  ...children: readonly (DomChild | readonly DomChild[])[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    if (props.className) {
      node.className = props.className;
    }
    if (props.attrs) {
      for (const [name, value] of Object.entries(props.attrs)) {
        if (value === null || value === undefined || value === false) {
          continue;
        }
        node.setAttribute(name, value === true ? '' : String(value));
      }
    }
    if (props.dataset) {
      for (const [name, value] of Object.entries(props.dataset)) {
        if (value !== undefined) {
          node.dataset[name] = value;
        }
      }
    }
    if (props.style) {
      for (const [name, value] of Object.entries(props.style)) {
        node.style.setProperty(toCssPropertyName(name), value);
      }
    }
    if (props.text !== undefined) {
      node.textContent = String(props.text);
    }
    if (props.html !== undefined) {
      node.innerHTML = props.html;
    }
    if (props.onClick) {
      // Все теги из HTMLElementTagNameMap — HTML-элементы с MouseEvent для click.
      const clickTarget: HTMLElement = node;
      clickTarget.addEventListener('click', props.onClick);
    }
  }
  for (const child of children) {
    appendChild(node, child);
  }
  return node;
}

/** Удаляет всё содержимое узла. */
export function clear(node: Element): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/** Форматирует целое число с пробелами между разрядами: 1250 -> "1 250". */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString();
  let grouped = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      grouped += ' ';
    }
    grouped += digits[i];
  }
  return sign + grouped;
}
