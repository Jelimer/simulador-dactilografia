/**
 * Tier 2 - Casos de Borde y Endurecimiento: api/tts.js y storageService.js
 *
 * Verifica:
 * 1. api/tts.js:
 *    - Mapeo de speed ('1.2' -> ttsspeed=1, '0.8' -> ttsspeed=0.8, vacíos/inválidos -> '1').
 *    - Rechazo HTTP 405 en métodos no soportados (PUT, DELETE, PATCH).
 *    - CORS endurecido con Vary: Origin, sin Access-Control-Allow-Credentials y aceptación sin Origin.
 *    - Propagación explícita de HTTP 429 upstream con mensaje en español.
 *    - Caché LRU en memoria con clearTtsCache() determinista y concurrencia máxima <= 4.
 * 2. storageService.js:
 *    - generateTheoryNoteId() monotónico creciente y saveTheoryNote() en ráfaga en el mismo ms
 *      (sin colisiones ni con id vacío '').
 *    - Poda progresiva por etapas ante QuotaExceededError sin sobre-podar colecciones posteriores
 *      cuando la primera etapa libera espacio suficiente.
 *    - Preservación intacta y compatibilidad de las 6 claves históricas de localStorage.
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { clearTtsCache } from '../../api/tts.js';
import storageService, {
    STORAGE_KEYS,
    generateTheoryNoteId,
    saveTheoryNote,
    getTheoryHistory,
    runMigrations
} from '../../src/services/storage/storageService.js';
import { setupTestStorage } from '../helpers/mockStorage.js';
import { resetStorageService } from '../helpers/contracts.js';

function createMockRes() {
    const headers = {};
    let statusCode = null;
    let jsonBody = null;
    let sentBody = null;
    let ended = false;

    const res = {
        setHeader(name, value) {
            headers[String(name).toLowerCase()] = value;
        },
        status(code) {
            statusCode = code;
            return {
                json(payload) {
                    jsonBody = payload;
                },
                send(payload) {
                    sentBody = payload;
                },
                end() {
                    ended = true;
                }
            };
        },
        getHeaders: () => headers,
        getStatus: () => statusCode,
        getJson: () => jsonBody,
        getSent: () => sentBody,
        isEnded: () => ended
    };

    return res;
}

describe('Tier 2: Endurecimiento de api/tts.js y storageService.js', () => {
    describe('1. api/tts.js: velocidad, 405, 429, CORS y caché LRU', () => {
        let originalFetch;

        beforeEach(() => {
            originalFetch = globalThis.fetch;
            clearTtsCache();
        });

        afterEach(() => {
            globalThis.fetch = originalFetch;
            clearTtsCache();
        });

        test('1.1 Mapeo exacto de speed: 1.2 -> ttsspeed=1, 0.8 -> ttsspeed=0.8 e inválidos -> ttsspeed=1', async () => {
            const observedSpeeds = [];
            globalThis.fetch = async (url) => {
                const parsed = new URL(url);
                observedSpeeds.push(parsed.searchParams.get('ttsspeed'));
                return {
                    ok: true,
                    arrayBuffer: async () => Buffer.from('audio-chunk').buffer
                };
            };

            const cases = [
                { speed: '1.2', text: 'Prueba rápida', expected: '1' },
                { speed: '0.8', text: 'Prueba lenta', expected: '0.8' },
                { speed: '1.0', text: 'Prueba normal', expected: '1' },
                { speed: '', text: 'Prueba vacía', expected: '1' },
                { speed: '0', text: 'Prueba cero', expected: '1' },
                { speed: '-0.5', text: 'Prueba negativa', expected: '1' },
                { speed: 'abc', text: 'Prueba inválida', expected: '1' }
            ];

            for (const c of cases) {
                const res = createMockRes();
                await handler(
                    { method: 'POST', headers: {}, body: { text: c.text, speed: c.speed } },
                    res
                );
                assert.equal(res.getStatus(), 200);
            }

            assert.deepEqual(
                observedSpeeds,
                cases.map(c => c.expected),
                'Los valores ttsspeed enviados a upstream deben coincidir exactamente'
            );
        });

        test('1.2 Métodos HTTP no soportados (PUT, DELETE, PATCH) retornan 405 con Allow', async () => {
            for (const method of ['PUT', 'DELETE', 'PATCH']) {
                const res = createMockRes();
                await handler({ method, headers: {} }, res);
                assert.equal(res.getStatus(), 405, `${method} debe responder HTTP 405`);
                assert.equal(res.getHeaders()['allow'], 'GET, POST, OPTIONS');
                assert.equal(res.getJson()?.error, 'Método no permitido.');
            }
        });

        test('1.3 CORS endurecido: Vary: Origin, sin Allow-Credentials y aceptación sin Origin', async () => {
            globalThis.fetch = async () => ({
                ok: true,
                arrayBuffer: async () => Buffer.from('ok').buffer
            });

            // 1. Origen permitido
            const resAllowed = createMockRes();
            await handler(
                { method: 'OPTIONS', headers: { origin: 'https://simulador-dactilografia.vercel.app' } },
                resAllowed
            );
            assert.equal(resAllowed.getStatus(), 200);
            assert.equal(resAllowed.getHeaders()['vary'], 'Origin');
            assert.equal(resAllowed.getHeaders()['access-control-allow-origin'], 'https://simulador-dactilografia.vercel.app');
            assert.equal(resAllowed.getHeaders()['access-control-allow-methods'], 'GET,OPTIONS,POST');
            assert.equal(resAllowed.getHeaders()['access-control-allow-credentials'], undefined);

            // 2. Origen no permitido no recibe ACAO
            const resDisallowed = createMockRes();
            await handler(
                { method: 'OPTIONS', headers: { origin: 'https://sitio-externo-no-autorizado.test' } },
                resDisallowed
            );
            assert.equal(resDisallowed.getHeaders()['vary'], 'Origin');
            assert.equal(resDisallowed.getHeaders()['access-control-allow-origin'], undefined);

            // 3. Sin cabecera Origin (same-origin o test) funciona normalmente
            const resNoOrigin = createMockRes();
            await handler(
                { method: 'GET', headers: {}, query: { text: 'Sin origen', speed: '1.0' } },
                resNoOrigin
            );
            assert.equal(resNoOrigin.getStatus(), 200);
            assert.equal(resNoOrigin.getHeaders()['vary'], 'Origin');
            assert.ok(Buffer.isBuffer(resNoOrigin.getSent()));
        });

        test('1.4 Propagación de HTTP 429 upstream con mensaje en español', async () => {
            globalThis.fetch = async () => ({
                ok: false,
                status: 429,
                arrayBuffer: async () => new ArrayBuffer(0)
            });

            const res = createMockRes();
            await handler(
                { method: 'POST', headers: {}, body: { text: 'Texto que dispara límite de tasa' } },
                res
            );
            assert.equal(res.getStatus(), 429);
            assert.ok(res.getJson()?.error?.includes('saturado'), 'Debe explicar en español la saturación 429');
        });

        test('1.5 Caché LRU acotada con clearTtsCache() determinista y concurrencia <= 4', async () => {
            let fetchCount = 0;
            let activeRequests = 0;
            let maxActiveRequests = 0;

            globalThis.fetch = async (url) => {
                fetchCount++;
                activeRequests++;
                if (activeRequests > maxActiveRequests) {
                    maxActiveRequests = activeRequests;
                }
                await new Promise(resolve => setTimeout(resolve, 10));
                activeRequests--;
                const q = new URL(url).searchParams.get('q') || '';
                return {
                    ok: true,
                    arrayBuffer: async () => Buffer.from(`mp3:${q}`).buffer
                };
            };

            // 12 oraciones de ~100 caracteres para garantizar 12 fragmentos independientes (> 90 chars c/u, sin agruparse en <= 180)
            const sentences = Array.from(
                { length: 12 },
                (_, i) => `Oración número ${String(i + 1).padStart(2, '0')} del expediente judicial extenso de práctica para comprobar concurrencia controlada.`
            );
            const longText = sentences.join(' ');

            const res1 = createMockRes();
            await handler({ method: 'POST', headers: {}, body: { text: longText, speed: '1.0' } }, res1);
            assert.equal(res1.getStatus(), 200);
            const firstFetchCount = fetchCount;
            assert.equal(firstFetchCount, 12, 'Debe dividir en 12 fragmentos independientes');
            assert.ok(maxActiveRequests <= 4, `Concurrencia máxima permitida es 4 (fue ${maxActiveRequests})`);

            // Segunda petición idéntica debe servirse desde caché LRU (0 llamadas fetch adicionales)
            const res2 = createMockRes();
            await handler({ method: 'POST', headers: {}, body: { text: longText, speed: '1.0' } }, res2);
            assert.equal(res2.getStatus(), 200);
            assert.equal(fetchCount, firstFetchCount, 'La caché LRU debe evitar llamadas upstream repetidas');
            assert.deepEqual(res2.getSent(), res1.getSent());

            // Misma frase con distinta velocidad ('0.8') usa clave distinta y consulta upstream
            const resSlow = createMockRes();
            await handler({ method: 'POST', headers: {}, body: { text: 'Fragmento único.', speed: '1.0' } }, resSlow);
            const afterNormal = fetchCount;
            const resSlow2 = createMockRes();
            await handler({ method: 'POST', headers: {}, body: { text: 'Fragmento único.', speed: '0.8' } }, resSlow2);
            assert.equal(fetchCount, afterNormal + 1, 'Velocidad 0.8 no debe colisionar en caché con velocidad 1.0');

            // clearTtsCache() fuerza recarga determinista
            clearTtsCache();
            const resAfterClear = createMockRes();
            await handler({ method: 'POST', headers: {}, body: { text: 'Fragmento único.', speed: '1.0' } }, resAfterClear);
            assert.equal(fetchCount, afterNormal + 2, 'clearTtsCache() debe invalidar el caché');
        });
    });

    describe('2. storageService.js: IDs monotónicos, poda progresiva y compatibilidad de 6 claves', () => {
        let mockStorage;
        let origDateNow;

        beforeEach(() => {
            mockStorage = setupTestStorage();
            resetStorageService(storageService);
            origDateNow = Date.now;
        });

        afterEach(() => {
            Date.now = origDateNow;
            if (mockStorage) {
                mockStorage.uninstall();
            }
        });

        test('2.1 generateTheoryNoteId y saveTheoryNote en ráfaga dentro del mismo milisegundo no colisionan ni ante id vacío', () => {
            // Congelar Date.now() para forzar ráfaga en el mismo milisegundo
            Date.now = () => 1765000000000;

            const burstIds = new Set();
            let prevNum = 0;
            for (let i = 0; i < 10; i++) {
                const id = generateTheoryNoteId([{ id: String(prevNum) }]);
                const num = Number(id);
                assert.equal(typeof id, 'string');
                assert.ok(num > prevNum, `ID ${id} debe ser estrictamente mayor a ${prevNum}`);
                assert.ok(!burstIds.has(id));
                burstIds.add(id);
                prevNum = num;
            }

            // Ráfaga de saveTheoryNote incluyendo id vacío '', espacios '   ' y undefined
            const saved1 = saveTheoryNote({ title: 'Nota 1', content: 'A' });
            const saved2 = saveTheoryNote({ id: '', title: 'Nota 2', content: 'B' });
            const saved3 = saveTheoryNote({ id: '   ', title: 'Nota 3', content: 'C' });
            const saved4 = saveTheoryNote({ id: null, title: 'Nota 4', content: 'D' });

            assert.ok(Array.isArray(saved4));
            assert.equal(saved4.length, 4, 'Ninguna nota en ráfaga debe sobrescribirse o colisionar');
            const ids = saved4.map(n => n.id);
            assert.equal(new Set(ids).size, 4, 'Los 4 IDs generados deben ser únicos');
            assert.ok(saved1.id && saved2.id && saved3.id && saved4.id);

            // Actualizar nota existente usando su ID explícito sí reemplaza sin duplicar
            const updated = saveTheoryNote({ id: saved2[0].id, title: 'Nota 2 Editada', content: 'B2' });
            assert.equal(updated.length, 4);
            assert.equal(getTheoryHistory().find(n => n.id === saved2[0].id)?.title, 'Nota 2 Editada');
        });

        test('2.2 Poda progresiva por etapas: si Etapa 1 (SIM_HISTORY) basta, no poda THEORY_HISTORY ni TRAINING_HISTORY', () => {
            // Sembrar 8 intentos de simulador (los 3 últimos con payload pesado) + 15 notas teóricas + 50 lecciones
            const heavyWords = Array.from({ length: 1200 }, (_, i) => ({ text: `palabra_${i}`, status: 'correct' }));
            const simHistory = Array.from({ length: 8 }, (_, i) => ({
                id: 100 + i,
                candidateName: 'Postulante Poda',
                accountedWords: 140,
                evaluatedOrig: i >= 5 ? heavyWords : [{ text: 'ok', status: 'correct' }],
                evaluatedTyped: i >= 5 ? heavyWords : [{ text: 'ok', status: 'correct' }]
            }));
            const theoryHistory = Array.from({ length: 15 }, (_, i) => ({
                id: String(2000 + i),
                title: `Apunte ${i}`,
                content: 'Contenido teórico breve.'
            }));
            const trainingHistory = Array.from({ length: 50 }, (_, i) => ({
                lessonId: (i % 10) + 1,
                wpm: 45,
                precision: 96,
                text: 'fj'
            }));

            mockStorage.setItem(STORAGE_KEYS.SIM_HISTORY, JSON.stringify(simHistory));
            mockStorage.setItem(STORAGE_KEYS.THEORY_HISTORY, JSON.stringify(theoryHistory));
            mockStorage.setItem(STORAGE_KEYS.TRAINING_HISTORY, JSON.stringify(trainingHistory));

            // Calcular cuota actual y fijar límite ajustado para que al podar SIM_HISTORY quepa un nuevo userName
            const currentBytes = Object.entries(mockStorage.getSnapshot())
                .reduce((acc, [k, v]) => acc + (k.length + v.length) * 2, 0);
            mockStorage.setQuotaLimit(currentBytes + 20);

            // Intentar guardar algo que excede por poco la cuota (dispara QuotaExceededError)
            const ok = storageService.setUserName('POSTULANTE_CON_NOMBRE_EXTENSO_PARA_FORZAR_CUOTA');
            assert.ok(ok);

            // Etapa 1 podó evaluatedOrig/evaluatedTyped de los intentos antiguos de SIM_HISTORY
            const simAfter = storageService.getSimHistory();
            assert.equal(simAfter.length, 8);
            assert.equal(simAfter[7].evaluatedOrig.length, 0, 'Etapa 1 debe compactar intentos antiguos del simulador');
            assert.equal(simAfter[0].evaluatedOrig.length, 1, 'Los 5 más recientes preservan detalle');

            // Etapa 2 y Etapa 3 NO debieron ejecutarse porque Etapa 1 liberó espacio suficiente
            assert.equal(storageService.getTheoryHistory().length, 15, 'No debe sobre-podar THEORY_HISTORY si Etapa 1 alcanzó');
            assert.equal(storageService.getTrainingHistory().length, 50, 'No debe sobre-podar TRAINING_HISTORY si Etapa 1 alcanzó');
        });

        test('2.3 Preservación exacta e interoperabilidad de las 6 claves históricas y migraciones', () => {
            assert.equal(STORAGE_KEYS.USER_NAME, 'dactilografia_userName');
            assert.equal(STORAGE_KEYS.THEME, 'dactilografia_theme');
            assert.equal(STORAGE_KEYS.CUSTOM_LEGAL_TEXTS, 'dactilografia_custom_legal_texts');
            assert.equal(STORAGE_KEYS.SIM_HISTORY, 'dactilografia_simulador_historial');
            assert.equal(STORAGE_KEYS.TRAINING_HISTORY, 'dactilografia_historial');
            assert.equal(STORAGE_KEYS.THEORY_HISTORY, 'dactilografia_teoria_historial');

            // Simular datos históricos de 2024 en localStorage crudo (alias + intentos legacy sin todos los campos)
            mockStorage.setItem('dactilografia_userName', 'Dra. Legacy');
            mockStorage.setItem('dactilografia_theme', 'light');
            mockStorage.setItem('dactilografia_custom_texts', JSON.stringify([
                { id: 77, title: 'Acuerdo Legacy', content: 'Texto histórico del fuero.' }
            ]));
            mockStorage.setItem('dactilografia_simulador_historial', JSON.stringify([
                { id: 500, candidateName: 'Dra. Legacy', accountedWords: 145, timeLimitMinutes: 5 }
            ]));
            mockStorage.setItem('dactilografia_historial', JSON.stringify([
                { lessonId: 4, wpm: 42, accuracy: 96, stars: 3 }
            ]));
            mockStorage.setItem('dactilografia_teoria_historial', JSON.stringify([
                { id: '900', title: 'Apunte 2024', content: '<b>Artículo 1</b>' }
            ]));

            runMigrations();

            assert.equal(storageService.getUserName(), 'Dra. Legacy');
            assert.equal(storageService.getTheme(), 'light');
            assert.equal(storageService.getCustomTexts().length, 1);
            assert.equal(storageService.getCustomTexts()[0].title, 'Acuerdo Legacy');
            assert.ok(mockStorage.getItem('dactilografia_custom_legal_texts'), 'Debe sincronizar clave canónica tras migración');
            assert.equal(storageService.getSimHistory()[0].passed, true);
            assert.equal(storageService.getTrainingHistory()[0].precision, 96);
            assert.equal(storageService.getTheoryHistory()[0].content, '<b>Artículo 1</b>');
        });
    });
});
