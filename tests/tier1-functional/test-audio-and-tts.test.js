/**
 * Tier 1 - Cobertura Funcional: Servicios de Audio y TTS
 *
 * Verifica de forma determinista:
 * 1. ttsService.js: stripHtml, splitTextIntoChunks, getPreferredSpanishVoice,
 *    createTtsController (pausa/reanudación en currentChunkIdx, anclaje V8 GC,
 *    stop, generateMp3 y revokeAudioUrl).
 * 2. typingAudio.js: síntesis de pulsación correcta/errónea, silencio global y por llamada,
 *    control de volumen, resumeAudioContext y closeAudioContext.
 * 3. ambientAudio.js: ciclo de vida start/stop, isRunning() y poda O(1) de timers
 *    garantizando getActiveTimersCount() === 0 al detener.
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
    stripHtml,
    splitTextIntoChunks,
    getPreferredSpanishVoice,
    createTtsController
} from '../../src/services/audio/ttsService.js';
import {
    getAudioContext,
    resumeAudioContext,
    setGlobalTypingMuted,
    setTypingVolume,
    playTypingSound,
    closeAudioContext
} from '../../src/services/audio/typingAudio.js';
import { createAmbientTyping } from '../../src/services/audio/ambientAudio.js';

function createMockAudioContextClass({ initialState = 'running' } = {}) {
    const instances = [];

    class MockAudioContext {
        constructor() {
            this.state = initialState;
            this.currentTime = 1.5;
            this.sampleRate = 44100;
            this.destination = { id: 'destination' };
            this.oscillators = [];
            this.gains = [];
            this.bufferSources = [];
            this.resumeCalls = 0;
            this.closeCalls = 0;
            instances.push(this);
        }

        async resume() {
            this.resumeCalls++;
            this.state = 'running';
        }

        async close() {
            this.closeCalls++;
            this.state = 'closed';
        }

        createOscillator() {
            const osc = {
                type: 'sine',
                frequency: {
                    values: [],
                    setValueAtTime(val, time) { this.values.push(['set', val, time]); },
                    exponentialRampToValueAtTime(val, time) { this.values.push(['exp', val, time]); },
                    linearRampToValueAtTime(val, time) { this.values.push(['lin', val, time]); }
                },
                connectedTo: null,
                startedAt: null,
                stoppedAt: null,
                connect(node) { this.connectedTo = node; },
                start(t) { this.startedAt = t; },
                stop(t) { this.stoppedAt = t; }
            };
            this.oscillators.push(osc);
            return osc;
        }

        createGain() {
            const gain = {
                gain: {
                    values: [],
                    setValueAtTime(val, time) { this.values.push(['set', val, time]); },
                    exponentialRampToValueAtTime(val, time) { this.values.push(['exp', val, time]); }
                },
                connectedTo: null,
                connect(node) { this.connectedTo = node; }
            };
            this.gains.push(gain);
            return gain;
        }

        createBuffer(channels, length, sampleRate) {
            const data = new Float32Array(length);
            return {
                numberOfChannels: channels,
                length,
                sampleRate,
                getChannelData: () => data
            };
        }

        createBufferSource() {
            const src = {
                buffer: null,
                playbackRate: { value: 1 },
                connect() {},
                start() {}
            };
            this.bufferSources.push(src);
            return src;
        }

        createBiquadFilter() {
            return {
                type: 'lowpass',
                frequency: { value: 0 },
                Q: { value: 1 },
                connect() {}
            };
        }
    }

    return { MockAudioContext, instances };
}

describe('Tier 1: Servicios de Audio y Síntesis TTS', () => {
    let prevWindow;
    let prevUtterance;
    let prevFetch;
    let prevCreateObjectURL;
    let prevRevokeObjectURL;

    beforeEach(() => {
        prevWindow = globalThis.window;
        prevUtterance = globalThis.SpeechSynthesisUtterance;
        prevFetch = globalThis.fetch;
        prevCreateObjectURL = URL.createObjectURL;
        prevRevokeObjectURL = URL.revokeObjectURL;
    });

    afterEach(async () => {
        await closeAudioContext();
        setGlobalTypingMuted(false);
        setTypingVolume(1.0);

        if (prevWindow === undefined) {
            delete globalThis.window;
        } else {
            Object.defineProperty(globalThis, 'window', {
                value: prevWindow,
                configurable: true,
                writable: true
            });
        }

        if (prevUtterance === undefined) {
            delete globalThis.SpeechSynthesisUtterance;
        } else {
            globalThis.SpeechSynthesisUtterance = prevUtterance;
        }

        globalThis.fetch = prevFetch;
        URL.createObjectURL = prevCreateObjectURL;
        URL.revokeObjectURL = prevRevokeObjectURL;
    });

    describe('1. ttsService.js: utilidades y controlador de pausa/reanudación', () => {
        test('1.1 stripHtml y splitTextIntoChunks normalizan y dividen respetando límites', () => {
            assert.equal(stripHtml(''), '');
            assert.equal(stripHtml('<p>Hola   <b>mundo</b></p><div>judicial</div>'), 'Hola mundo judicial');

            assert.deepEqual(splitTextIntoChunks('   '), []);
            assert.deepEqual(splitTextIntoChunks('Oración corta.', 180), ['Oración corta.']);

            const longText = 'Primera oración jurídica del expediente. Segunda oración con detalle procesal amplio. Tercera oración final del párrafo de estudio.';
            const chunks = splitTextIntoChunks(longText, 70);
            assert.ok(chunks.length >= 2, 'Debe dividirse en múltiples fragmentos');
            for (const c of chunks) {
                assert.ok(c.length <= 70, `Fragmento excede 70 chars: ${c.length}`);
            }

            // Múltiples palabras que superan maxLength en conjunto
            const multiWords = 'palabra '.repeat(30).trim();
            const wordChunks = splitTextIntoChunks(multiWords, 50);
            assert.ok(wordChunks.length >= 4);
            for (const c of wordChunks) {
                assert.ok(c.length <= 50, `Subfragmento excede 50 chars: ${c.length}`);
            }
        });

        test('1.2 getPreferredSpanishVoice prioriza es-AR sobre otras variantes de español', () => {
            globalThis.window = {
                speechSynthesis: {
                    getVoices: () => [
                        { name: 'English US', lang: 'en-US' },
                        { name: 'Español España', lang: 'es-ES' },
                        { name: 'Español Argentina', lang: 'es_AR' }
                    ]
                }
            };

            const preferred = getPreferredSpanishVoice();
            assert.equal(preferred?.name, 'Español Argentina');

            const fallback = getPreferredSpanishVoice([
                { name: 'English US', lang: 'en-US' },
                { name: 'Español México', lang: 'es-MX' }
            ]);
            assert.equal(fallback?.name, 'Español México');

            const none = getPreferredSpanishVoice([{ name: 'English US', lang: 'en-US' }]);
            assert.equal(none, null);
        });

        test('1.3 createTtsController pausa y reanuda exactamente en currentChunkIdx sin reiniciar', async () => {
            const spokenUtterances = [];
            let cancelCalls = 0;

            class MockUtterance {
                constructor(text) {
                    this.text = text;
                    this.rate = 1;
                    this.lang = '';
                    this.voice = null;
                    this.onend = null;
                    this.onerror = null;
                    this.onboundary = null;
                }
            }
            globalThis.SpeechSynthesisUtterance = MockUtterance;
            globalThis.window = {
                speechSynthesis: {
                    getVoices: () => [{ name: 'Arg', lang: 'es-AR' }],
                    speak: (utt) => { spokenUtterances.push(utt); },
                    cancel: () => { cancelCalls++; }
                }
            };

            const states = [];
            const chunkEvents = [];
            const controller = createTtsController({
                onStateChange: (s) => states.push(s),
                onChunkChange: (idx, total) => chunkEvents.push({ idx, total })
            });

            // 3 oraciones largas para garantizar 3 chunks (> 180 chars entre ellas)
            const s1 = 'Artículo primero del reglamento general de ingreso judicial de la provincia de Corrientes. '.repeat(2).trim();
            const s2 = 'Artículo segundo sobre plazos perentorios y notificaciones electrónicas vigentes en el fuero. '.repeat(2).trim();
            const s3 = 'Artículo tercero relativo al examen práctico de dactilografía y evaluación de precisión. '.repeat(2).trim();
            const fullText = `${s1} ${s2} ${s3}`;

            await controller.speak(fullText, 1.25);

            assert.equal(controller.getState(), 'playing');
            assert.equal(spokenUtterances.length, 1);
            assert.equal(controller.getProgress().current, 0);
            assert.ok(controller.getProgress().total >= 3);
            assert.equal(globalThis.window.__activeTtsUtterance, spokenUtterances[0], 'Debe anclar utterance en window contra V8 GC');
            assert.equal(spokenUtterances[0].rate, 1.25);

            // Avanzar al chunk 1 completando el chunk 0
            spokenUtterances[0].onend();
            assert.equal(controller.getProgress().current, 1);
            assert.equal(spokenUtterances.length, 2);
            const secondChunkText = spokenUtterances[1].text;

            // Pausar en chunk 1
            controller.pause();
            assert.equal(controller.getState(), 'paused');
            assert.equal(controller.getProgress().current, 1, 'La pausa debe preservar currentChunkIdx === 1');
            assert.equal(globalThis.window.__activeTtsUtterance, undefined, 'Al pausar debe limpiar referencia activa');
            const cancelsAtPause = cancelCalls;

            // Reanudar: debe volver a locutar el chunk 1, NO el chunk 0
            controller.resume();
            assert.equal(controller.getState(), 'playing');
            assert.equal(controller.getProgress().current, 1);
            assert.equal(spokenUtterances.length, 3);
            assert.equal(spokenUtterances[2].text, secondChunkText, 'Debe reanudar exactamente desde el fragmento pausado');
            assert.equal(cancelCalls, cancelsAtPause);

            // Detener: resetea cursor a 0 e idle
            controller.stop();
            assert.equal(controller.getState(), 'idle');
            assert.equal(controller.getProgress().current, 0);
            assert.ok(states.includes('paused'));
            assert.ok(chunkEvents.some(e => e.idx === 1));
        });

        test('1.4 generateMp3 y revokeAudioUrl gestionan Blob URLs sin fugas', async () => {
            const created = [];
            const revoked = [];
            let seq = 0;

            URL.createObjectURL = () => {
                const u = `blob:mock-${++seq}`;
                created.push(u);
                return u;
            };
            URL.revokeObjectURL = (u) => {
                revoked.push(u);
            };
            globalThis.fetch = async () => ({
                ok: true,
                blob: async () => new Blob(['mp3-data'], { type: 'audio/mpeg' })
            });

            const controller = createTtsController();
            const url1 = await controller.generateMp3('<p>Texto de prueba</p>', '1.0');
            assert.equal(url1, 'blob:mock-1');
            assert.equal(controller.getState(), 'idle');

            // Al generar otro MP3, debe revocar el anterior automáticamente
            const url2 = await controller.generateMp3('Segundo texto', '0.8');
            assert.equal(url2, 'blob:mock-2');
            assert.deepEqual(revoked, ['blob:mock-1']);

            // Revocación explícita idempotente
            controller.revokeAudioUrl();
            controller.revokeAudioUrl();
            assert.deepEqual(revoked, ['blob:mock-1', 'blob:mock-2']);
        });
    });

    describe('2. typingAudio.js: síntesis, volumen, silencio y ciclo de AudioContext', () => {
        test('2.1 playTypingSound sintetiza click correcto y buzzer de error respetando mute y volumen', async () => {
            const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'suspended' });
            globalThis.window = { AudioContext: MockAudioContext };

            // 1. Pulsación correcta
            setTypingVolume(1.5);
            playTypingSound(true, false);
            assert.equal(instances.length, 1);
            const ctx = instances[0];
            assert.equal(ctx.resumeCalls, 1, 'Debe intentar reanudar AudioContext suspendido');
            assert.equal(ctx.oscillators.length, 1);
            assert.equal(ctx.oscillators[0].type, 'triangle');
            // peakGain = 0.04 * 1.5 = 0.06
            assert.ok(Math.abs(ctx.gains[0].gain.values[0][1] - 0.06) < 1e-6);

            // 2. Pulsación errónea (sawtooth)
            playTypingSound(false, false, { volume: 0.5 });
            assert.equal(ctx.oscillators.length, 2);
            assert.equal(ctx.oscillators[1].type, 'sawtooth');
            // peakGain = 0.07 * 1.5 * 0.5 = 0.0525
            assert.ok(Math.abs(ctx.gains[1].gain.values[0][1] - 0.0525) < 1e-6);

            // 3. Silencio por llamada individual y global
            playTypingSound(true, true);
            assert.equal(ctx.oscillators.length, 2, 'Mute por parámetro no debe crear oscilador');

            setGlobalTypingMuted(true);
            playTypingSound(true, false);
            assert.equal(ctx.oscillators.length, 2, 'Mute global no debe crear oscilador');

            // 4. Volumen máximo clampeado a 2.0
            setGlobalTypingMuted(false);
            setTypingVolume(10);
            playTypingSound(true, false);
            assert.equal(ctx.oscillators.length, 3);
            assert.ok(Math.abs(ctx.gains[2].gain.values[0][1] - 0.08) < 1e-6, 'Volumen global debe clampearse a 2.0');

            // 5. resumeAudioContext y closeAudioContext
            const resumed = await resumeAudioContext();
            assert.equal(resumed, true);
            assert.equal(getAudioContext(), ctx);

            await closeAudioContext();
            assert.equal(ctx.closeCalls, 1);
            assert.equal(ctx.state, 'closed');
        });
    });

    describe('3. ambientAudio.js: control de estado y poda O(1) de timers', () => {
        test('3.1 start/stop controlan estado y podan todos los timers dejando getActiveTimersCount() === 0', async () => {
            const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
            const addedListeners = [];
            const removedListeners = [];

            globalThis.window = {
                AudioContext: MockAudioContext,
                addEventListener: (type, fn) => addedListeners.push({ type, fn }),
                removeEventListener: (type, fn) => removedListeners.push({ type, fn })
            };

            const ambient = createAmbientTyping();
            assert.equal(ambient.isRunning(), false);
            assert.equal(ambient.getActiveTimersCount(), 0);

            ambient.start();
            assert.equal(ambient.isRunning(), true);
            assert.equal(instances.length, 1);
            assert.equal(ambient.getActiveTimersCount(), 10, 'Debe programar 10 postulantes virtuales');
            assert.equal(addedListeners.length, 2, 'Debe registrar listeners keydown y click');

            // Llamar start() repetido es idempotente
            ambient.start();
            assert.equal(instances.length, 1);
            assert.equal(ambient.getActiveTimersCount(), 10);

            // Permitir que algunos timers disparen y comprobar que la poda activa acota el Set
            await new Promise((resolve) => setTimeout(resolve, 160));
            assert.ok(ambient.isRunning());
            assert.ok(
                ambient.getActiveTimersCount() <= 40,
                `El conteo de timers debe mantenerse acotado por auto-poda (fue ${ambient.getActiveTimersCount()})`
            );

            // Detener y validar limpieza total inmediata
            ambient.stop();
            assert.equal(ambient.isRunning(), false);
            assert.equal(ambient.getActiveTimersCount(), 0, 'getActiveTimersCount() debe ser exactamente 0 tras stop()');
            assert.equal(instances[0].closeCalls, 1, 'Debe cerrar el AudioContext');
            assert.equal(removedListeners.length, 2, 'Debe remover listeners keydown y click');

            // Esperar un breve lapso tras stop() para confirmar que no re-programa timers huérfanos
            await new Promise((resolve) => setTimeout(resolve, 60));
            assert.equal(ambient.getActiveTimersCount(), 0);
        });
    });
});
