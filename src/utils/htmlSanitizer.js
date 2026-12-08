/**
 * @file htmlSanitizer.js
 * @description Utilidades puras ESM para sanitización de HTML enriquecido y extracción segura de texto plano,
 * compatibles con entornos de navegador (DOMParser) y Node.js / SSR sin dependencias externas.
 */

const ALLOWED_TAGS = new Set([
    'b',
    'strong',
    'i',
    'em',
    'u',
    'p',
    'div',
    'br',
    'span',
    'mark',
    'font',
]);

const DANGEROUS_TAGS = new Set([
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'svg',
    'math',
    'link',
    'meta',
]);

const BLOCK_OR_BREAK_TAGS = new Set([
    'br',
    'p',
    'div',
    'li',
    'ul',
    'ol',
    'tr',
    'td',
    'th',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'article',
    'section',
    'header',
    'footer',
    'aside',
    'main',
    'nav',
    'hr',
    'pre',
]);

const ALLOWED_STYLE_PROPERTIES = new Set([
    'background-color',
    'color',
    'text-align',
    'font-weight',
    'font-style',
    'text-decoration',
]);

const ALLOWED_ALIGN_VALUES = new Set(['left', 'right', 'center', 'justify']);

const DANGEROUS_VALUE_PATTERN = /(?:url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|@import|behavior\s*:|-moz-binding|\\)/i;

const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const NAMED_COLOR_PATTERN = /^[a-z]{3,24}$/i;
const RGB_COLOR_PATTERN = /^rgba?\(\s*(?:\d{1,3}%?\s*[,\s]\s*){2}\d{1,3}%?(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i;

const TEXT_ALIGN_PATTERN = /^(?:left|right|center|justify|start|end|inherit|initial|unset)$/i;
const FONT_WEIGHT_PATTERN = /^(?:normal|bold|bolder|lighter|inherit|initial|unset|[1-9]\d{2}|1000)$/i;
const FONT_STYLE_PATTERN = /^(?:normal|italic|oblique|inherit|initial|unset)$/i;
const TEXT_DECORATION_PATTERN = /^(?:none|underline|overline|line-through|inherit|initial|unset)(?:\s+(?:none|underline|overline|line-through))*$/i;

/**
 * Escapa caracteres especiales HTML en contenido textual.
 * @param {string} value
 * @returns {string}
 */
function escapeHtmlText(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Escapa caracteres especiales HTML en valores de atributos.
 * @param {string} value
 * @returns {string}
 */
function escapeHtmlAttr(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Decodifica entidades HTML básicas y numéricas de forma segura.
 * @param {string} value
 * @returns {string}
 */
function decodeBasicEntities(value) {
    if (!value) return '';
    return value
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
        .replace(/&#(\d+);/g, (_, dec) => {
            const code = Number.parseInt(dec, 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : '';
        })
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
            const code = Number.parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : '';
        })
        .replace(/&amp;/gi, '&');
}

/**
 * Valida un valor de color seguro (hex, palabra clave o rgb/rgba).
 * @param {string} raw
 * @returns {string|null}
 */
function sanitizeColorValue(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const cleaned = decodeBasicEntities(raw).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (!cleaned || DANGEROUS_VALUE_PATTERN.test(cleaned)) return null;

    if (
        HEX_COLOR_PATTERN.test(cleaned) ||
        NAMED_COLOR_PATTERN.test(cleaned) ||
        RGB_COLOR_PATTERN.test(cleaned)
    ) {
        return cleaned;
    }
    return null;
}

/**
 * Valida y filtra declaraciones CSS inline seguras.
 * @param {string} rawStyle
 * @returns {string|null}
 */
function sanitizeStyleValue(rawStyle) {
    if (!rawStyle || typeof rawStyle !== 'string') return null;
    const withoutComments = decodeBasicEntities(rawStyle).replace(/\/\*[\s\S]*?\*\//g, '');
    if (DANGEROUS_VALUE_PATTERN.test(withoutComments)) {
        // Seguiremos validando declaración por declaración para rescatar propiedades limpias
    }

    const declarations = withoutComments.split(';');
    const safeDeclarations = [];

    for (const decl of declarations) {
        const colonIdx = decl.indexOf(':');
        if (colonIdx <= 0) continue;

        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();

        if (!ALLOWED_STYLE_PROPERTIES.has(prop) || !val) continue;
        if (DANGEROUS_VALUE_PATTERN.test(val)) continue;

        let valid = false;
        if (prop === 'background-color' || prop === 'color') {
            valid = sanitizeColorValue(val) !== null;
        } else if (prop === 'text-align') {
            valid = TEXT_ALIGN_PATTERN.test(val);
        } else if (prop === 'font-weight') {
            valid = FONT_WEIGHT_PATTERN.test(val);
        } else if (prop === 'font-style') {
            valid = FONT_STYLE_PATTERN.test(val);
        } else if (prop === 'text-decoration') {
            valid = TEXT_DECORATION_PATTERN.test(val);
        }

        if (valid) {
            safeDeclarations.push(`${prop}: ${val}`);
        }
    }

    return safeDeclarations.length > 0 ? safeDeclarations.join('; ') : null;
}

/**
 * Valida el atributo `align`.
 * @param {string} rawAlign
 * @returns {string|null}
 */
function sanitizeAlignValue(rawAlign) {
    if (!rawAlign || typeof rawAlign !== 'string') return null;
    const cleaned = decodeBasicEntities(rawAlign).trim().toLowerCase();
    return ALLOWED_ALIGN_VALUES.has(cleaned) ? cleaned : null;
}

/**
 * Serializa de forma segura un árbol DOM ya parseado por DOMParser.
 * @param {Node} node
 * @returns {string}
 */
function serializeSafeDomNode(node) {
    if (!node) return '';

    // Node.TEXT_NODE === 3
    if (node.nodeType === 3) {
        return escapeHtmlText(node.nodeValue || '');
    }

    // Node.ELEMENT_NODE === 1
    if (node.nodeType === 1) {
        const tag = node.tagName.toLowerCase();

        // Eliminar íntegramente etiquetas peligrosas junto con su contenido
        if (DANGEROUS_TAGS.has(tag)) {
            return '';
        }

        let childrenHtml = '';
        for (let i = 0; i < node.childNodes.length; i += 1) {
            childrenHtml += serializeSafeDomNode(node.childNodes[i]);
        }

        // Desenvolver etiquetas benignas no listadas conservando su contenido
        if (!ALLOWED_TAGS.has(tag)) {
            return childrenHtml;
        }

        if (tag === 'br') {
            return '<br>';
        }

        const safeAttrs = [];
        if (node.hasAttribute('style')) {
            const safeStyle = sanitizeStyleValue(node.getAttribute('style'));
            if (safeStyle) {
                safeAttrs.push(`style="${escapeHtmlAttr(safeStyle)}"`);
            }
        }
        if (node.hasAttribute('align')) {
            const safeAlign = sanitizeAlignValue(node.getAttribute('align'));
            if (safeAlign) {
                safeAttrs.push(`align="${escapeHtmlAttr(safeAlign)}"`);
            }
        }
        if (node.hasAttribute('color')) {
            const safeColor = sanitizeColorValue(node.getAttribute('color'));
            if (safeColor) {
                safeAttrs.push(`color="${escapeHtmlAttr(safeColor)}"`);
            }
        }

        const attrsStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
        return `<${tag}${attrsStr}>${childrenHtml}</${tag}>`;
    }

    // Comentarios y otros tipos de nodos se descartan
    return '';
}

/**
 * Parsea la cadena de atributos de una etiqueta HTML en el fallback SSR/Node.
 * @param {string} attrString
 * @returns {string}
 */
function filterTagAttributesSsr(attrString) {
    if (!attrString || !attrString.trim()) return '';

    const safeAttrs = [];
    const seen = new Set();
    let i = 0;
    const len = attrString.length;

    while (i < len) {
        while (i < len && /\s/.test(attrString[i])) i += 1;
        if (i >= len) break;

        if (attrString[i] === '/') {
            i += 1;
            continue;
        }

        const nameStart = i;
        while (i < len && !/[\s=/>]/.test(attrString[i])) i += 1;
        const attrName = attrString.slice(nameStart, i).toLowerCase();
        if (!attrName) {
            i += 1;
            continue;
        }

        while (i < len && /\s/.test(attrString[i])) i += 1;

        let attrVal = '';
        if (i < len && attrString[i] === '=') {
            i += 1;
            while (i < len && /\s/.test(attrString[i])) i += 1;

            if (i < len && (attrString[i] === '"' || attrString[i] === "'")) {
                const quote = attrString[i];
                i += 1;
                const valStart = i;
                while (i < len && attrString[i] !== quote) i += 1;
                attrVal = attrString.slice(valStart, i);
                if (i < len && attrString[i] === quote) i += 1;
            } else {
                const valStart = i;
                while (i < len && !/[\s>]/.test(attrString[i])) i += 1;
                attrVal = attrString.slice(valStart, i);
            }
        }

        // Descartar on* y atributos no permitidos
        if (attrName.startsWith('on') || seen.has(attrName)) {
            continue;
        }

        if (attrName === 'style') {
            const safeStyle = sanitizeStyleValue(attrVal);
            if (safeStyle) {
                safeAttrs.push(`style="${escapeHtmlAttr(safeStyle)}"`);
                seen.add(attrName);
            }
            continue;
        }

        if (DANGEROUS_VALUE_PATTERN.test(decodeBasicEntities(attrVal))) {
            continue;
        }

        if (attrName === 'align') {
            const safeAlign = sanitizeAlignValue(attrVal);
            if (safeAlign) {
                safeAttrs.push(`align="${escapeHtmlAttr(safeAlign)}"`);
                seen.add(attrName);
            }
        } else if (attrName === 'color') {
            const safeColor = sanitizeColorValue(attrVal);
            if (safeColor) {
                safeAttrs.push(`color="${escapeHtmlAttr(safeColor)}"`);
                seen.add(attrName);
            }
        }
    }

    return safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
}

/**
 * Elimina comentarios HTML y etiquetas peligrosas con su contenido en una pasada SSR.
 * @param {string} input
 * @returns {string}
 */
function stripDangerousBlocksSsr(input) {
    let current = input;
    let previous;
    let iterations = 0;

    do {
        previous = current;
        current = current
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<!--[\s\S]*$/g, '')
            .replace(
                /<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
                ''
            );
        iterations += 1;
    } while (current !== previous && iterations < 20);

    current = current
        .replace(/<\/?(?:embed|link|meta)\b[^>]*\/?>/gi, '')
        .replace(/<(?:script|style|iframe|object|svg|math)\b[^>]*>[\s\S]*$/gi, '')
        .replace(/<\/(?:script|style|iframe|object|svg|math)\b[^>]*>/gi, '');

    return current;
}

/**
 * Escanea etiquetas respetando comillas y aplica lista blanca + unwrap en SSR.
 * @param {string} input
 * @returns {string}
 */
function filterTagsSsr(input) {
    let result = '';
    let i = 0;
    const len = input.length;

    while (i < len) {
        if (input[i] !== '<') {
            result += input[i];
            i += 1;
            continue;
        }

        // Solo tratar como etiqueta si empieza con </?[a-zA-Z]
        const nextChar = input[i + 1] || '';
        const isClosingCandidate = nextChar === '/' && /[a-zA-Z]/.test(input[i + 2] || '');
        const isOpeningCandidate = /[a-zA-Z]/.test(nextChar);

        if (!isClosingCandidate && !isOpeningCandidate) {
            result += input[i];
            i += 1;
            continue;
        }

        // Encontrar el '>' de cierre respetando comillas
        let j = i + 1;
        let quote = null;
        while (j < len) {
            const ch = input[j];
            if (quote) {
                if (ch === quote) quote = null;
            } else if (ch === '"' || ch === "'") {
                quote = ch;
            } else if (ch === '>') {
                break;
            }
            j += 1;
        }

        if (j >= len) {
            // Etiqueta sin cerrar: escapar '<' para no dejar fragmentos inyectables
            result += '&lt;';
            i += 1;
            continue;
        }

        const rawInner = input.slice(i + 1, j);
        i = j + 1;

        const isClosing = rawInner.startsWith('/');
        const body = isClosing ? rawInner.slice(1).trim() : rawInner.trim();
        const match = /^([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*)$/.exec(body);

        if (!match) continue;

        const tagName = match[1].toLowerCase();
        const attrPart = match[2] || '';

        if (DANGEROUS_TAGS.has(tagName)) {
            continue;
        }

        // Desenvolver etiquetas benignas no listadas conservando su contenido interno
        if (!ALLOWED_TAGS.has(tagName)) {
            continue;
        }

        if (tagName === 'br') {
            if (!isClosing) {
                result += '<br>';
            }
            continue;
        }

        if (isClosing) {
            result += `</${tagName}>`;
        } else {
            const safeAttrStr = filterTagAttributesSsr(attrPart);
            result += `<${tagName}${safeAttrStr}>`;
        }
    }

    return result;
}

/**
 * Fallback de sanitización para Node/SSR sin DOMParser.
 * Aplica bucle hasta punto fijo para neutralizar etiquetas anidadas (ej. `<scr<script>ipt>`).
 * @param {string} html
 * @returns {string}
 */
function sanitizeRichHtmlSsr(html) {
    let current = html;
    let previous;
    let iterations = 0;
    const MAX_ITERATIONS = 20;

    do {
        previous = current;
        current = stripDangerousBlocksSsr(current);
        current = filterTagsSsr(current);
        current = current.replace(/(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/gi, '');
        iterations += 1;
    } while (current !== previous && iterations < MAX_ITERATIONS);

    return current;
}

/**
 * Sanitiza HTML enriquecido de apuntes preservando únicamente formato seguro de texto.
 *
 * @param {string} html - Fragmento HTML potencialmente inseguro.
 * @returns {string} HTML sanitizado seguro para insertar en el DOM.
 */
export function sanitizeRichHtml(html) {
    if (!html || typeof html !== 'string') {
        return '';
    }

    if (typeof DOMParser !== 'undefined') {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            if (doc && doc.body) {
                let output = '';
                for (let i = 0; i < doc.body.childNodes.length; i += 1) {
                    output += serializeSafeDomNode(doc.body.childNodes[i]);
                }
                return output;
            }
        } catch {
            // Caer al sanitizador SSR si DOMParser falla en un entorno parcial
        }
    }

    return sanitizeRichHtmlSsr(html);
}

/**
 * Extrae texto plano normalizado de un árbol DOM ya parseado por DOMParser,
 * excluyendo etiquetas peligrosas y separando bloques con espacios.
 * @param {Node} node
 * @returns {string}
 */
function extractTextFromDomNode(node) {
    if (!node) return '';
    if (node.nodeType === 3) {
        return node.nodeValue || '';
    }
    if (node.nodeType === 1) {
        const tag = node.tagName.toLowerCase();
        if (DANGEROUS_TAGS.has(tag)) {
            return '';
        }
        let text = '';
        for (let i = 0; i < node.childNodes.length; i += 1) {
            text += extractTextFromDomNode(node.childNodes[i]);
        }
        if (BLOCK_OR_BREAK_TAGS.has(tag)) {
            return ` ${text} `;
        }
        return text;
    }
    return '';
}

/**
 * Extrae texto plano en el fallback SSR/Node respetando comillas dentro de etiquetas
 * y eliminando sintaxis como `<b/onclick=...>` o `<span title="a > b">`.
 * @param {string} html
 * @returns {string}
 */
function extractPlainTextSsr(html) {
    let current = html;
    let previous;
    let iterations = 0;
    const MAX_ITERATIONS = 20;

    do {
        previous = current;
        current = stripDangerousBlocksSsr(current);

        let result = '';
        let i = 0;
        const len = current.length;

        while (i < len) {
            if (current[i] !== '<') {
                result += current[i];
                i += 1;
                continue;
            }

            const nextChar = current[i + 1] || '';
            const isClosingCandidate = nextChar === '/' && /[a-zA-Z]/.test(current[i + 2] || '');
            const isOpeningCandidate = /[a-zA-Z]/.test(nextChar);

            if (!isClosingCandidate && !isOpeningCandidate) {
                result += current[i];
                i += 1;
                continue;
            }

            let j = i + 1;
            let quote = null;
            while (j < len) {
                const ch = current[j];
                if (quote) {
                    if (ch === quote) quote = null;
                } else if (ch === '"' || ch === "'") {
                    quote = ch;
                } else if (ch === '>') {
                    break;
                }
                j += 1;
            }

            if (j >= len) {
                result += current[i];
                i += 1;
                continue;
            }

            const rawInner = current.slice(i + 1, j);
            i = j + 1;

            const isClosing = rawInner.startsWith('/');
            const body = isClosing ? rawInner.slice(1).trim() : rawInner.trim();
            const match = /^([a-zA-Z][a-zA-Z0-9:-]*)/.exec(body);

            if (match && BLOCK_OR_BREAK_TAGS.has(match[1].toLowerCase())) {
                result += ' ';
            }
        }

        current = result;
        iterations += 1;
    } while (current !== previous && iterations < MAX_ITERATIONS);

    return decodeBasicEntities(current).replace(/\s+/g, ' ').trim();
}

/**
 * Extrae texto plano normalizado desde HTML sin ejecutar scripts ni cargar recursos externos.
 *
 * @param {string} html - Cadena HTML o texto simple.
 * @returns {string} Texto plano limpio y normalizado.
 */
export function extractPlainText(html) {
    if (!html || typeof html !== 'string') {
        return '';
    }

    if (typeof DOMParser !== 'undefined') {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            if (doc && doc.body) {
                return extractTextFromDomNode(doc.body).replace(/\s+/g, ' ').trim();
            }
        } catch {
            // Caer al extractor SSR
        }
    }

    return extractPlainTextSsr(html);
}
