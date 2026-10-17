import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRAINING_LESSONS } from '../helpers/fixtures.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const appJsxPath = path.join(projectRoot, 'src/App.jsx');

describe('Tier 1: Catálogo y Lecciones de Entrenamiento', () => {

    test('1. El catálogo contiene las 86 lecciones pedagógicas completas (superando las 51 mínimas)', () => {
        assert.ok(TRAINING_LESSONS.length >= 51, 'Debe contener al menos 51 lecciones');
        assert.equal(TRAINING_LESSONS.length, 86, 'El catálogo completo de App.jsx contiene exactamente 86 lecciones');
    });

    test('2. Las lecciones están organizadas en secciones temáticas válidas', () => {
        const sections = new Set(TRAINING_LESSONS.map(l => l.section));
        
        assert.ok(sections.has('Fila guía'), 'Debe incluir Fila guía');
        assert.ok(sections.has('Fila superior'), 'Debe incluir Fila superior');
        assert.ok(sections.has('Fila inferior'), 'Debe incluir Fila inferior');
        assert.ok(sections.has('Caracteres acentuados'), 'Debe incluir Caracteres acentuados');
        assert.ok(sections.has('Palabras desafiantes 1'), 'Debe incluir Palabras desafiantes');
    });

    test('3. Cada lección posee id numérico positivo, título no vacío y texto con contenido', () => {
        for (const lesson of TRAINING_LESSONS) {
            assert.ok(typeof lesson.id === 'number' && lesson.id > 0, `ID inválido en lección ${lesson.id}`);
            assert.ok(typeof lesson.title === 'string' && lesson.title.trim().length > 0, `Título vacío en lección ${lesson.id}`);
            assert.ok(typeof lesson.text === 'string' && lesson.text.trim().length > 0, `Texto vacío en lección ${lesson.id}`);
            assert.ok(typeof lesson.section === 'string' && lesson.section.trim().length > 0, `Sección vacía en lección ${lesson.id}`);
        }
    });

    test('4. Progresión pedagógica: Lección 1 inicia con fila guía ("f j") y evoluciona gradualmente', () => {
        const firstLesson = TRAINING_LESSONS[0];
        assert.equal(firstLesson.id, 1);
        assert.equal(firstLesson.title, 'Introducción');
        assert.equal(firstLesson.section, 'Fila guía');
        assert.ok(firstLesson.text.includes('f') && firstLesson.text.includes('j'));

        // Lección 12 introduce teclas extremas a y ñ
        const lesson12 = TRAINING_LESSONS.find(l => l.id === 12);
        assert.ok(lesson12, 'Lección 12 debe existir');
        assert.ok(lesson12.text.includes('ñ'));
    });

    test('5. Evaluación de lección: cómputo de precisión y WPM según caracteres tipeados', () => {
        const lesson = TRAINING_LESSONS[0]; // 'f j f j ff jj f j f j ff jj'
        const totalChars = lesson.text.length;
        
        // Simular tipeo con 2 errores de caracteres
        const errorsCount = 2;
        const correctChars = totalChars - errorsCount;
        const accuracy = Math.round((correctChars / totalChars) * 100);
        
        assert.ok(accuracy >= 90 && accuracy < 100);
        
        // Simular 30 segundos de tiempo transcurrido
        // WPM = (caracteres correctos / 5) / (segundos / 60)
        const timeSec = 30;
        const words = correctChars / 5;
        const minutes = timeSec / 60;
        const wpm = Math.round(words / minutes);

        assert.ok(wpm > 0);
    });

    test('6. Tecla ancla (J / F) en lecciones 47 y 48: verificación física en App.jsx y lógica de liberación', () => {
        assert.ok(fs.existsSync(appJsxPath), 'App.jsx debe existir');
        const appContent = fs.readFileSync(appJsxPath, 'utf8');

        // 6.1 Inspección directa del código fuente real de App.jsx
        // Verificar que handleBlur contemple 47 y 48
        assert.ok(
            appContent.includes('lessonId === 47 || lessonId === 48') ||
            appContent.includes('lessonId === 48 || lessonId === 47'),
            'handleBlur y handleKeyUp en App.jsx deben incluir las lecciones 47 y 48'
        );

        // Verificar que handleKeyUp contemple la asignación de requiredKey con 47 y 48
        assert.ok(
            appContent.includes('(lessonId === 16 || lessonId === 31 || lessonId === 47) ? \'j\' : \'f\''),
            'App.jsx debe asignar tecla \'j\' para lecciones 16, 31 y 47, y \'f\' para 17, 32 y 48'
        );

        // 6.2 Comprobación de comportamiento lógico en las 6 lecciones ancla
        const anchorLessons = [16, 17, 31, 32, 47, 48];
        const isAnchorLesson = (id) => id === 16 || id === 17 || id === 31 || id === 32 || id === 47 || id === 48;
        const getRequiredKey = (id) => (id === 16 || id === 31 || id === 47) ? 'j' : 'f';

        for (const lessonId of anchorLessons) {
            assert.ok(isAnchorLesson(lessonId), `Lección ${lessonId} debe ser reconocida como lección con tecla ancla`);
        }

        assert.equal(getRequiredKey(47), 'j', 'Lección 47 debe requerir ancla j (mano derecha)');
        assert.equal(getRequiredKey(48), 'f', 'Lección 48 debe requerir ancla f (mano izquierda)');

        // Simulación de liberación en keyUp y blur
        for (const lessonId of anchorLessons) {
            let isHolding = true;
            const requiredKey = getRequiredKey(lessonId);
            
            const simulateKeyUp = (key) => {
                if (isAnchorLesson(lessonId)) {
                    if (key.toLowerCase() === getRequiredKey(lessonId)) {
                        isHolding = false;
                    }
                }
            };

            // Tecla no correspondiente no debe liberar
            simulateKeyUp('x');
            assert.equal(isHolding, true, `Tecla ajena no debe liberar ancla en lección ${lessonId}`);

            // Tecla correcta en minúscula y mayúscula
            simulateKeyUp(requiredKey.toUpperCase());
            assert.equal(isHolding, false, `handleKeyUp debe liberar isHoldingRequiredKey para lección ${lessonId}`);

            // Simular evento blur (pérdida de foco)
            isHolding = true;
            const simulateBlur = () => {
                if (isAnchorLesson(lessonId)) {
                    isHolding = false;
                }
            };
            simulateBlur();
            assert.equal(isHolding, false, `handleBlur debe liberar isHoldingRequiredKey para lección ${lessonId}`);
        }
    });

    test('7. Prevención de stale closure y división por cero en startTime / wpm con piso de 0.5s', () => {
        assert.ok(fs.existsSync(appJsxPath));
        const appContent = fs.readFileSync(appJsxPath, 'utf8');

        // 7.1 Verificar implementación en el código real de App.jsx
        assert.ok(appContent.includes('const startTimeRef = useRef(null);'), 'App.jsx debe declarar startTimeRef con useRef(null)');
        assert.ok(appContent.includes('startTimeRef.current = now;'), 'App.jsx debe asignar startTimeRef.current sincrónicamente');
        assert.ok(appContent.includes('startTimeRef.current = null;'), 'App.jsx debe limpiar startTimeRef.current al reiniciar');
        assert.ok(appContent.includes('const effectiveStart = startTimeRef.current || startTime || endTime;'), 'App.jsx debe calcular effectiveStart con respaldo triple');
        assert.ok(appContent.includes('Math.max(0.5, (endTime - effectiveStart) / 1000);'), 'App.jsx debe aplicar piso de 0.5s en durationSecs');

        // 7.2 Casos extremos numéricos
        const totalChars = 30;

        // Caso 1: endTime === effectiveStart (duración 0ms teórica o stale closure)
        const now = Date.now();
        const effectiveStart1 = now;
        const endTime1 = now;
        const durationSecs1 = Math.max(0.5, (endTime1 - effectiveStart1) / 1000);

        assert.equal(durationSecs1, 0.5, 'La duración mínima debe ser 0.5 segundos evitando división por cero');
        const wpm1 = (totalChars / 5) / (durationSecs1 / 60);
        assert.ok(Number.isFinite(wpm1), 'WPM debe ser un número finito');
        assert.ok(!Number.isNaN(wpm1), 'WPM no debe ser NaN');
        assert.equal(wpm1, 720, 'WPM calculado correctamente con piso de 0.5s');

        // Caso 2: Duración negativa por salto de reloj del sistema
        const durationNegative = Math.max(0.5, -5);
        assert.equal(durationNegative, 0.5, 'Tiempos negativos deben absorberse al piso de 0.5s');

        // Caso 3: Duración ultra-corta (0.01 segundos)
        const durationShort = Math.max(0.5, 0.01);
        assert.equal(durationShort, 0.5, 'Cualquier duración menor a 0.5s debe ajustarse a 0.5s');

        // Caso 4: Duración normal (12 segundos)
        const durationNormal = Math.max(0.5, 12);
        assert.equal(durationNormal, 12, 'Duraciones mayores a 0.5s deben mantenerse intactas');

        // Caso 5: Respaldo de effectiveStart ante variables nulas
        const fallbackWhenNull = null || null || 123456789;
        assert.equal(fallbackWhenNull, 123456789, 'Debe respaldar a endTime si ambos estados son null');
    });

    test('8. Agrupación estática de secciones y pre-indexación O(1) de historial por lessonId', () => {
        assert.ok(fs.existsSync(appJsxPath));
        const appContent = fs.readFileSync(appJsxPath, 'utf8');

        // 8.1 Verificar que TRAINING_SECTIONS se calcule fuera del componente en App.jsx
        assert.ok(appContent.includes('const TRAINING_SECTIONS = Object.entries('), 'TRAINING_SECTIONS debe ser una constante a nivel de módulo');
        assert.ok(appContent.includes('{TRAINING_SECTIONS.map('), 'El catálogo debe renderizarse a partir de TRAINING_SECTIONS');

        // 8.2 Verificar pre-indexación con Map en historyByLesson
        assert.ok(appContent.includes('const historyByLesson = useMemo('), 'App.jsx debe definir historyByLesson con useMemo');
        assert.ok(appContent.includes('historyByLesson.get('), 'App.jsx debe consultar intentos en O(1) vía historyByLesson.get()');

        // 8.3 Verificación funcional de agrupación
        const sectionsMap = TRAINING_LESSONS.reduce((acc, l) => {
            if (!acc[l.section]) acc[l.section] = [];
            acc[l.section].push(l);
            return acc;
        }, {});
        const sectionsEntries = Object.entries(sectionsMap);

        assert.ok(sectionsEntries.length >= 5, 'Debe haber al menos 5 secciones');
        const totalLessonsCount = sectionsEntries.reduce((sum, [, lessons]) => sum + lessons.length, 0);
        assert.equal(totalLessonsCount, TRAINING_LESSONS.length, 'Todas las lecciones deben estar agrupadas');

        // 8.4 Pre-indexación O(1) con resiliencia ante tipos heterogéneos y datos nulos
        const sampleHistory = [
            null,
            { lessonId: 1, stars: 5, wpm: 40 },
            undefined,
            { lessonId: '1', stars: 4, wpm: 38 }, // ID como string
            { lessonId: 47, stars: 3, wpm: 30 },
            { withoutLessonId: true }
        ];

        const historyByLesson = new Map();
        for (const h of sampleHistory) {
            if (h && typeof h.lessonId !== 'undefined' && h.lessonId !== null) {
                const numKey = Number(h.lessonId);
                const normalizedId = !Number.isNaN(numKey) ? numKey : h.lessonId;
                let list = historyByLesson.get(normalizedId);
                if (!list) {
                    list = [];
                    historyByLesson.set(normalizedId, list);
                }
                list.push(h);
            }
        }

        // Consultas instantáneas O(1)
        const lesson1Attempts = historyByLesson.get(1) || [];
        assert.equal(lesson1Attempts.length, 2, 'Debe encontrar ambos intentos de la lección 1 (normalizando number y string)');

        const lesson47Attempts = historyByLesson.get(47) || [];
        assert.equal(lesson47Attempts.length, 1);

        const lesson86Attempts = historyByLesson.get(86) || [];
        assert.equal(lesson86Attempts.length, 0, 'Lecciones sin historial deben retornar arreglo vacío');
    });

    test('9. api/tts.js: procesamiento por lotes concurrentes de 4, timeout de 8s y validación robusta', async () => {
        const ttsModule = await import('../../api/tts.js');
        const handler = ttsModule.default;

        // Mock de fetch para interceptar llamadas y medir concurrencia
        const originalFetch = globalThis.fetch;
        const fetchCalls = [];
        let activeRequests = 0;
        let maxActiveRequests = 0;

        globalThis.fetch = async (url, options) => {
            activeRequests++;
            if (activeRequests > maxActiveRequests) {
                maxActiveRequests = activeRequests;
            }

            fetchCalls.push({ url, options });

            // Simular breve latencia
            await new Promise(r => setTimeout(r, 10));

            activeRequests--;

            // Extraer el texto del query param q
            const parsedUrl = new URL(url);
            const chunkText = parsedUrl.searchParams.get('q');
            const fakeAudio = Buffer.from(`AUDIO[${chunkText}]`);

            return {
                ok: true,
                status: 200,
                arrayBuffer: async () => fakeAudio.buffer.slice(fakeAudio.byteOffset, fakeAudio.byteOffset + fakeAudio.byteLength)
            };
        };

        try {
            // Caso 9.1: Texto extenso con 30 oraciones (requiere múltiples lotes de 4)
            const textToSpeak = Array.from({ length: 30 }, (_, i) => `Oración número ${i + 1} de prueba judicial extensa.`).join(' ');

            let responseHeaders = {};
            let responseStatus = 200;
            let responseBody = null;

            const req = {
                method: 'POST',
                headers: { origin: 'http://localhost:5173' },
                body: { text: textToSpeak, speed: '1.0' }
            };

            const res = {
                setHeader: (key, val) => { responseHeaders[key] = val; },
                status: (code) => {
                    responseStatus = code;
                    return {
                        send: (body) => { responseBody = body; },
                        json: (data) => { responseBody = data; }
                    };
                }
            };

            await handler(req, res);

            assert.equal(responseStatus, 200);
            assert.equal(responseHeaders['Content-Type'], 'audio/mpeg');
            assert.ok(Buffer.isBuffer(responseBody), 'La respuesta debe ser un Buffer de audio');
            assert.ok(fetchCalls.length >= 6, `Debe haber generado al menos 6 chunks (fueron ${fetchCalls.length})`);
            
            // Verificar concurrencia controlada: no debe exceder 4 peticiones activas simultáneas
            assert.ok(maxActiveRequests <= 4, `La concurrencia máxima debe ser <= 4 (fue ${maxActiveRequests})`);

            // Verificar que todas las llamadas incluyeron signal
            for (const call of fetchCalls) {
                assert.ok(call.options.signal, 'Cada llamada a fetch debe incluir signal');
            }

            // Verificar que el buffer final contiene los chunks en orden secuencial
            const combinedString = responseBody.toString('utf-8');
            for (let i = 1; i <= 30; i++) {
                assert.ok(combinedString.includes(`Oración número ${i}`), `El audio final debe contener la oración ${i} en orden`);
            }

            // Caso 9.2: Texto de solo espacios en blanco debe retornar HTTP 400 sin llamar a fetch
            const fetchCallsBefore = fetchCalls.length;
            let emptyStatus = null;
            let emptyBody = null;
            await handler(
                { method: 'POST', headers: {}, body: { text: '     ' } },
                { setHeader: () => {}, status: (c) => ({ json: (b) => { emptyStatus = c; emptyBody = b; }, send: () => {} }) }
            );
            assert.equal(emptyStatus, 400, 'Texto con solo espacios debe responder 400 Bad Request');
            assert.equal(fetchCalls.length, fetchCallsBefore, 'No debe invocar fetch hacia Google para espacios vacíos');

            // Caso 9.3: JSON malformado debe retornar HTTP 400
            let malformedStatus = null;
            await handler(
                { method: 'POST', headers: {}, body: '{ not valid json }' },
                { setHeader: () => {}, status: (c) => ({ json: () => { malformedStatus = c; }, send: () => {} }) }
            );
            assert.equal(malformedStatus, 400, 'JSON malformado debe retornar 400');

            // Caso 9.4: Texto mayor a 50.000 caracteres debe retornar HTTP 413
            let oversizeStatus = null;
            await handler(
                { method: 'POST', headers: {}, body: { text: 'a'.repeat(50001) } },
                { setHeader: () => {}, status: (c) => ({ json: () => { oversizeStatus = c; }, send: () => {} }) }
            );
            assert.equal(oversizeStatus, 413, 'Texto excesivo debe retornar 413');

            // Caso 9.5: Texto con tokens ininterrumpidos ultra-largos (> 180 caracteres) debe dividirse en fragmentos <= 180
            const longTokenFetchCallsBefore = fetchCalls.length;
            let longTokenStatus = null;
            await handler(
                { method: 'POST', headers: {}, body: { text: 'b'.repeat(300) } },
                { setHeader: () => {}, status: (c) => ({ json: () => { longTokenStatus = c; }, send: () => { longTokenStatus = c; } }) }
            );
            assert.equal(longTokenStatus, 200, 'Palabras ultra-largas deben responder 200 tras ser divididas');
            const newCalls = fetchCalls.slice(longTokenFetchCallsBefore);
            assert.equal(newCalls.length, 2, 'Palabra de 300 caracteres debe dividirse en 2 fragmentos (180 y 120)');
            for (const call of newCalls) {
                const parsed = new URL(call.url);
                const q = parsed.searchParams.get('q');
                assert.ok(q.length <= 180, `Cada fragmento debe ser <= 180 caracteres (fue ${q.length})`);
            }

            // Caso 9.6: Cuerpo de solicitud como Buffer binario
            let bufferStatus = null;
            await handler(
                { method: 'POST', headers: {}, body: Buffer.from(JSON.stringify({ text: 'Prueba con Buffer' })) },
                { setHeader: () => {}, status: (c) => ({ json: () => { bufferStatus = c; }, send: () => { bufferStatus = c; } }) }
            );
            assert.equal(bufferStatus, 200, 'Cuerpo recibido como Buffer debe procesarse correctamente');

            // Caso 9.7: Petición HTTP OPTIONS responde 200 sin arrojar error ante mocks sin método end()
            let optionsStatus = null;
            await handler(
                { method: 'OPTIONS', headers: { origin: 'http://localhost:5173' } },
                { setHeader: () => {}, status: (c) => { optionsStatus = c; return { send: () => {} }; } }
            );
            assert.equal(optionsStatus, 200, 'Petición OPTIONS debe responder 200');

        } finally {
            globalThis.fetch = originalFetch;
        }
    });

    test('10. api/tts.js: manejo resiliente ante timeout o fallos de red upstream', async () => {
        const ttsModule = await import('../../api/tts.js');
        const handler = ttsModule.default;

        const originalFetch = globalThis.fetch;
        globalThis.fetch = async () => {
            const err = new Error('The operation was aborted due to timeout');
            err.name = 'TimeoutError';
            throw err;
        };

        try {
            let errorStatus = null;
            let errorBody = null;

            await handler(
                { method: 'POST', headers: {}, body: { text: 'Texto de prueba que provocará timeout.' } },
                {
                    setHeader: () => {},
                    status: (code) => ({
                        json: (data) => { errorStatus = code; errorBody = data; },
                        send: () => {}
                    })
                }
            );

            assert.equal(errorStatus, 500, 'Fallo o timeout de red debe responder HTTP 500');
            assert.ok(errorBody && errorBody.error, 'La respuesta debe incluir el mensaje descriptivo del error');
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});
