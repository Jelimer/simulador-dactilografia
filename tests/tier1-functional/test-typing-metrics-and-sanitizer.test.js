/**
 * Tier 1 - Cobertura Funcional: Métricas de Tipeo O(N) y Sanitización HTML
 *
 * Verifica:
 * 1. typingMetrics.js: equivalencia matemática exacta de getWordCursorState()
 *    frente a split(/\s+/) en cadenas vacías, espacios múltiples, trailing spaces,
 *    saltos de línea, tabs, caracteres acentuados y entradas inválidas.
 * 2. htmlSanitizer.js: bloqueo estricto de XSS (<script>, <iframe>, <svg>, on*,
 *    javascript:/vbscript:/data:text/html, etiquetas anidadas <scr<script>ipt>),
 *    preservación de formato seguro y colores rgb()/rgba(), unwrap de etiquetas benignas
 *    y extracción segura de texto plano con decodificación de entidades.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getWordCursorState } from '../../src/utils/typingMetrics.js';
import { sanitizeRichHtml, extractPlainText } from '../../src/utils/htmlSanitizer.js';

function referenceCursorState(typedText) {
    if (!typedText || typeof typedText !== 'string') {
        return { currentWordIndex: 0, enteredWordsCount: 0 };
    }
    const words = typedText.trim().split(/\s+/).filter(Boolean);
    const enteredWordsCount = words.length;
    if (enteredWordsCount === 0) {
        return { currentWordIndex: 0, enteredWordsCount: 0 };
    }
    const currentWordIndex = /\s$/.test(typedText)
        ? enteredWordsCount
        : Math.max(0, enteredWordsCount - 1);
    return { currentWordIndex, enteredWordsCount };
}

describe('Tier 1: Métricas de Tipeo y Sanitizador HTML', () => {
    describe('1. typingMetrics.js: getWordCursorState()', () => {
        test('1.1 Equivalencia exacta contra split(/\\s+/) en todos los casos borde', () => {
            const samples = [
                '',
                ' ',
                '     ',
                '\t\n\r  ',
                'a',
                'a ',
                '   hola',
                'hola   ',
                'hola mundo',
                'hola   mundo   judicial',
                'hola   mundo   judicial ',
                'En\tla\tciudad\nde\r\nCorrientes',
                'En\tla\tciudad\nde\r\nCorrientes\n',
                'Artículo 14 bis — Resolución N° 20/26, ñandú y pingüino.',
                'Texto\u00A0con\u00A0espacio\u00A0duro ',
                'uno dos tres '.repeat(120),
                'uno dos tres '.repeat(120).trimEnd()
            ];

            for (const sample of samples) {
                const actual = getWordCursorState(sample);
                const expected = referenceCursorState(sample);
                assert.deepEqual(
                    actual,
                    expected,
                    `Desajuste para muestra ${JSON.stringify(sample.slice(0, 40))}`
                );
            }
        });

        test('1.2 Entradas no-string (null, undefined, número, objeto) retornan estado cero seguro', () => {
            const zero = { currentWordIndex: 0, enteredWordsCount: 0 };
            assert.deepEqual(getWordCursorState(null), zero);
            assert.deepEqual(getWordCursorState(undefined), zero);
            assert.deepEqual(getWordCursorState(12345), zero);
            assert.deepEqual(getWordCursorState({}), zero);
        });
    });

    describe('2. htmlSanitizer.js: sanitizeRichHtml() y extractPlainText()', () => {
        test('2.1 Bloquea etiquetas peligrosas (<script>, <iframe>, <svg>, <object>, <style>) y su contenido', () => {
            const payload = [
                '<p>Texto legítimo</p>',
                '<script>alert("xss")</script>',
                '<iframe src="https://evil.test">contenido</iframe>',
                '<svg onload="alert(1)"><circle cx="5" cy="5" r="4"/></svg>',
                '<object data="evil.swf">obj</object>',
                '<embed src="evil.swf">',
                '<style>body{background:url(javascript:alert(1))}</style>',
                '<math><mi>x</mi></math>',
                '<meta http-equiv="refresh" content="0;url=http://evil">'
            ].join('');

            const clean = sanitizeRichHtml(payload);
            assert.equal(clean, '<p>Texto legítimo</p>');
            assert.ok(!/script|iframe|svg|object|embed|style|math|meta|alert/i.test(clean));
        });

        test('2.2 Neutraliza etiquetas anidadas (<scr<script>ipt>), handlers on* y esquemas peligrosos', () => {
            const nestedOnly = '<scr<script>ipt>alert(1)</scr</script>ipt>';
            const cleanNestedOnly = sanitizeRichHtml(nestedOnly);
            assert.ok(!cleanNestedOnly.toLowerCase().includes('<script'), 'No debe reconstruir <script> tras iteraciones');
            assert.ok(!cleanNestedOnly.includes('alert(1)'), 'No debe conservar payload de script anidado');

            const nestedWithPrefix = '<b>Seguro</b><scr<script>ipt>alert(1)</scr</script>ipt>';
            const cleanNested = sanitizeRichHtml(nestedWithPrefix);
            assert.ok(!cleanNested.toLowerCase().includes('<script'), 'No debe reconstruir <script> tras iteraciones');
            assert.ok(!cleanNested.includes('alert(1)'));
            assert.ok(cleanNested.includes('<b>Seguro</b>'));

            const eventHandlers = `<div onclick="alert(1)" onMouseOver='fetch("x")' ONERROR=evil()>Contenido</div>`;
            const cleanEvents = sanitizeRichHtml(eventHandlers);
            assert.equal(cleanEvents, '<div>Contenido</div>');

            const uriPayload = '<span style="background-color: url(javascript:alert(1)); color: #112233">Prueba</span><p>javascript:alert(2) vbscript:msgbox(1)</p>';
            const cleanUri = sanitizeRichHtml(uriPayload);
            assert.ok(!/javascript:|vbscript:|url\(/i.test(cleanUri));
            assert.ok(cleanUri.includes('color: #112233'));
        });

        test('2.3 Preserva formato seguro, estilos rgb()/rgba(), align/color válidos y hace unwrap de etiquetas benignas', () => {
            const rich = [
                '<h1>Título Principal</h1>',
                '<article><p align="justify" style="text-align: center; background-color: rgb(254, 240, 138); color: rgba(0, 43, 92, 0.95); font-weight: bold; position: fixed">Párrafo <strong>jurídico</strong> y <em>subrayado</em></p></article>',
                '<font color="#002B5C" size="99">Nota</font>',
                '<ul><li>Punto uno</li></ul>',
                '<br>'
            ].join('');

            const clean = sanitizeRichHtml(rich);
            assert.ok(clean.startsWith('Título Principal'), 'h1 debe desenvolverse conservando su texto');
            assert.ok(!clean.includes('<h1') && !clean.includes('<article') && !clean.includes('<ul') && !clean.includes('<li'));
            assert.ok(clean.includes('align="justify"'));
            assert.ok(clean.includes('background-color: rgb(254, 240, 138)'));
            assert.ok(clean.includes('color: rgba(0, 43, 92, 0.95)'));
            assert.ok(!clean.includes('position: fixed'), 'Propiedad CSS no listada debe eliminarse');
            assert.ok(clean.includes('<strong>jurídico</strong>'));
            assert.ok(clean.includes('<font color="#002B5C">Nota</font>'));
            assert.ok(clean.includes('Punto uno'));
            assert.ok(clean.includes('<br>'));
        });

        test('2.4 Entradas inválidas o nulas en sanitizeRichHtml y extractPlainText retornan cadena vacía', () => {
            assert.equal(sanitizeRichHtml(''), '');
            assert.equal(sanitizeRichHtml(null), '');
            assert.equal(sanitizeRichHtml(undefined), '');
            assert.equal(sanitizeRichHtml(42), '');

            assert.equal(extractPlainText(''), '');
            assert.equal(extractPlainText(null), '');
            assert.equal(extractPlainText(undefined), '');
        });

        test('2.5 extractPlainText decodifica entidades, separa bloques y excluye bloques peligrosos sin ejecutar scripts', () => {
            const html = '<p>Art.&nbsp;14 &amp; &quot;Garantías&quot;</p><div>&lt;Derecho&gt; &#39;Procesal&#39;</div><script>window.__hacked = true;</script><svg><text>oculto</text></svg>';
            const plain = extractPlainText(html);

            assert.equal(plain, `Art. 14 & "Garantías" <Derecho> 'Procesal'`);
            assert.equal(globalThis.window?.__hacked, undefined);
        });

        test('2.6 Regresión Gate 2: extractPlainText y sanitizeRichHtml manejan separador / y comillas con > en etiquetas', () => {
            assert.equal(extractPlainText('<b/onclick=alert(1)>Hola</b>'), 'Hola');
            assert.equal(extractPlainText('<span title="a > b">Hola</span>'), 'Hola');
            assert.equal(
                extractPlainText('<p/id="x" data-expr=\'1 > 0\'>Texto</p><div title="x > y">Final</div>'),
                'Texto Final'
            );

            assert.equal(sanitizeRichHtml('<b/onclick=alert(1)>Hola</b>'), '<b>Hola</b>');
            assert.equal(sanitizeRichHtml('<span title="a > b">Hola</span>'), '<span>Hola</span>');
        });
    });
});
