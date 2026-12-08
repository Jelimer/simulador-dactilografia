/**
 * Tier 3 - Interacciones y Renderizado SSR: PreparacionTeorica.jsx
 *
 * Verifica mediante Vite ssrLoadModule + react-dom/server:
 * 1. Renderizado SSR completo de PreparacionTeorica sin errores en Node.js.
 * 2. Interfaz 100% en español (encabezados, opciones de voz/velocidad, historial).
 * 3. Atributos de accesibilidad ARIA clave:
 *    - Editor con role="textbox", aria-multiline="true" y aria-labelledby.
 *    - Botones de formato, acciones y borrado con type="button" y aria-label.
 * 4. Lectura segura del historial dactilografia_teoria_historial (incluyendo
 *    saneamiento de contenido con etiquetas peligrosas y tolerancia a JSON corrupto).
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import { setupTestStorage } from '../helpers/mockStorage.js';
import storageService, { STORAGE_KEYS } from '../../src/services/storage/storageService.js';
import { resetStorageService } from '../helpers/contracts.js';

describe('Tier 3: PreparacionTeorica (Renderizado SSR vía Vite)', () => {
    let mockStorage;
    let viteServer;

    beforeEach(async () => {
        mockStorage = setupTestStorage();
        resetStorageService(storageService);
        viteServer = await createServer({
            server: { middlewareMode: true },
            logLevel: 'silent'
        });
    });

    afterEach(async () => {
        if (viteServer) {
            await viteServer.close();
            viteServer = null;
        }
        if (mockStorage) {
            mockStorage.uninstall();
        }
    });

    test('1. Renderiza interfaz completa en español con atributos ARIA esenciales', async () => {
        const mod = await viteServer.ssrLoadModule('./src/components/PreparacionTeorica.jsx');
        const PreparacionTeorica = mod.default;

        const html = renderToString(React.createElement(PreparacionTeorica));

        assert.ok(html.includes('Preparación Teórica - Generador de Audio de Estudio'));
        assert.ok(html.includes('Voz Neuronal Argentina (Descargar MP3)'));
        assert.ok(html.includes('Voz Local del Navegador (Instantánea)'));
        assert.ok(html.includes('Historial de Textos Teóricos Guardados'));
        assert.ok(html.includes('No tienes apuntes teóricos guardados en el historial.'));

        // Atributos ARIA clave del editor enriquecido
        assert.ok(html.includes('role="textbox"'), 'El editor debe declarar role="textbox"');
        assert.ok(html.includes('aria-multiline="true"'), 'El editor debe declarar aria-multiline="true"');
        assert.ok(html.includes('aria-labelledby="teoria-editor-label"'));

        // Botones con type="button" y aria-label en español
        assert.ok(html.includes('aria-label="Negrita"'));
        assert.ok(html.includes('aria-label="Cursiva"'));
        assert.ok(html.includes('aria-label="Subrayado"'));
        assert.ok(html.includes('aria-label="Resaltar en amarillo"'));
        assert.ok(html.includes('aria-label="Guardar apuntes en el historial"'));
        assert.ok(html.includes('aria-label="Generar audio para estudio"'));
        assert.ok(html.includes('aria-label="Cargar ejemplo del manual"'));

        // Todos los elementos <button ...> deben tener type="button"
        const buttonTags = html.match(/<button\b[^>]*>/g) || [];
        assert.ok(buttonTags.length >= 10, 'Debe renderizar los botones de barra y acción');
        for (const btn of buttonTags) {
            assert.ok(btn.includes('type="button"'), `Botón sin type="button": ${btn}`);
        }
    });

    test('2. Renderiza historial de apuntes desde localStorage sanitizando vistas previas', async () => {
        mockStorage.setItem(
            STORAGE_KEYS.THEORY_HISTORY,
            JSON.stringify([
                {
                    id: '1765000001001',
                    title: 'Apunte Constitucional',
                    content: '<p>Garantías procesales</p><script>alert("xss")</script>',
                    timestamp: '08/12/2026, 10:00'
                }
            ])
        );

        const mod = await viteServer.ssrLoadModule('./src/components/PreparacionTeorica.jsx');
        const PreparacionTeorica = mod.default;

        const html = renderToString(React.createElement(PreparacionTeorica));

        assert.ok(html.includes('Apunte Constitucional'));
        assert.ok(html.includes('Garantías procesales'));
        assert.ok(!html.includes('alert(&quot;xss&quot;)') && !html.includes('alert("xss")'), 'La vista previa no debe incluir scripts del apunte');
        assert.ok(html.includes('aria-label="Borrar todo el historial de textos teóricos"'));
    });

    test('3. Degrada limpiamente en SSR si dactilografia_teoria_historial contiene JSON corrupto', async () => {
        mockStorage.corrupt(STORAGE_KEYS.THEORY_HISTORY, '{corrupto!!!');

        const mod = await viteServer.ssrLoadModule('./src/components/PreparacionTeorica.jsx');
        const PreparacionTeorica = mod.default;

        let html = '';
        assert.doesNotThrow(() => {
            html = renderToString(React.createElement(PreparacionTeorica));
        });
        assert.ok(html.includes('No tienes apuntes teóricos guardados en el historial.'));
    });
});
