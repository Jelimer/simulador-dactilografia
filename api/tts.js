const splitTextIntoChunks = (text, maxLength = 180) => {
    const cleanText = (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim();
    if (!cleanText) return [];
    if (cleanText.length <= maxLength) return [cleanText];

    const chunks = [];
    let currentChunk = "";

    // Split by punctuation
    const sentences = cleanText.match(/[^.!?]+[.!?]+|[^.!?]+/g) || [cleanText];

    for (let sentence of sentences) {
        sentence = sentence.trim();
        if (!sentence) continue;

        if (currentChunk.length + sentence.length + 1 <= maxLength) {
            currentChunk = currentChunk ? `${currentChunk} ${sentence}` : sentence;
        } else {
            if (currentChunk) {
                chunks.push(currentChunk);
                currentChunk = "";
            }

            if (sentence.length > maxLength) {
                const words = sentence.split(' ');
                let subChunk = "";
                for (const word of words) {
                    if (word.length > maxLength) {
                        if (subChunk) {
                            chunks.push(subChunk);
                            subChunk = "";
                        }
                        for (let j = 0; j < word.length; j += maxLength) {
                            const slice = word.slice(j, j + maxLength);
                            if (slice.length === maxLength) {
                                chunks.push(slice);
                            } else {
                                subChunk = slice;
                            }
                        }
                    } else if (subChunk.length + word.length + 1 <= maxLength) {
                        subChunk = subChunk ? `${subChunk} ${word}` : word;
                    } else {
                        if (subChunk) chunks.push(subChunk);
                        subChunk = word;
                    }
                }
                if (subChunk) currentChunk = subChunk;
            } else {
                currentChunk = sentence;
            }
        }
    }
    if (currentChunk) chunks.push(currentChunk);
    return chunks;
};

const MAX_CACHE_ENTRIES = 40;
const MAX_CACHE_BYTES = 2 * 1024 * 1024; // ~2 MB
const ttsCache = new Map();
let ttsCacheBytes = 0;

export function clearTtsCache() {
    ttsCache.clear();
    ttsCacheBytes = 0;
}

function getCachedChunk(cacheKey) {
    if (!ttsCache.has(cacheKey)) {
        return null;
    }
    const buffer = ttsCache.get(cacheKey);
    // Actualizar posición LRU moviendo al final del Map
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, buffer);
    return buffer;
}

function setCachedChunk(cacheKey, buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length > MAX_CACHE_BYTES) {
        return;
    }
    if (ttsCache.has(cacheKey)) {
        const prev = ttsCache.get(cacheKey);
        ttsCacheBytes -= prev.length;
        ttsCache.delete(cacheKey);
    }
    while ((ttsCache.size >= MAX_CACHE_ENTRIES || ttsCacheBytes + buffer.length > MAX_CACHE_BYTES) && ttsCache.size > 0) {
        const oldestKey = ttsCache.keys().next().value;
        const oldestBuffer = ttsCache.get(oldestKey);
        ttsCacheBytes -= oldestBuffer.length;
        ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, buffer);
    ttsCacheBytes += buffer.length;
}

export default async function handler(req, res) {
    // Configuración CORS endurecida (sin Access-Control-Allow-Credentials; mantiene peticiones sin Origin)
    const allowedOrigins = ['https://simulador-dactilografia.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
    const origin = req.headers?.origin;
    res.setHeader('Vary', 'Origin');
    if (origin && allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    const method = req.method === undefined ? 'GET' : String(req.method).toUpperCase();

    if (method === 'OPTIONS') {
        const response = res.status(200);
        if (response && typeof response.end === 'function') {
            response.end();
        } else if (response && typeof response.send === 'function') {
            response.send('');
        }
        return;
    }

    if (method !== 'GET' && method !== 'POST') {
        res.setHeader('Allow', 'GET, POST, OPTIONS');
        return res.status(405).json({ error: 'Método no permitido.' });
    }

    try {
        let text = '';
        let speed = '1.0';

        if (method === 'POST') {
            let body = req.body;
            if (typeof Buffer !== 'undefined' && Buffer.isBuffer(body)) {
                body = body.toString('utf-8');
            }
            if (typeof body === 'string') {
                try {
                    body = JSON.parse(body);
                } catch {
                    return res.status(400).json({ error: 'JSON malformado en cuerpo de solicitud.' });
                }
            }
            text = body?.text;
            speed = body?.speed ?? '1.0';
        } else {
            text = req.query?.text;
            speed = req.query?.speed ?? '1.0';
        }

        if (typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ error: 'El parámetro de texto es obligatorio.' });
        }

        // Límite de tamaño para evitar abusos o timeouts en Vercel, pero permitiendo textos largos (aprox 10-15 páginas)
        if (text.length > 50000) {
            return res.status(413).json({ error: 'El texto es demasiado largo. El límite es de 50.000 caracteres por solicitud para evitar saturación.' });
        }

        const chunks = splitTextIntoChunks(text);
        if (chunks.length === 0) {
            return res.status(400).json({ error: 'El parámetro de texto es obligatorio.' });
        }

        const parsed = Number(speed);
        const speedParam = Number.isFinite(parsed) && parsed > 0 && parsed < 1 ? '0.8' : '1';

        const buffers = [];
        const BATCH_SIZE = 4;

        for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
            const batch = chunks.slice(i, i + BATCH_SIZE);
            const batchBuffers = await Promise.all(
                batch.map(async (chunk) => {
                    const cacheKey = `${speedParam}:${chunk}`;
                    const cached = getCachedChunk(cacheKey);
                    if (cached) {
                        return cached;
                    }

                    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=es-AR&client=tw-ob&q=${encodeURIComponent(chunk)}&ttsspeed=${speedParam}`;
                    const response = await fetch(url, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36'
                        },
                        signal: (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function')
                            ? AbortSignal.timeout(8000)
                            : undefined
                    });

                    if (!response.ok) {
                        if (response.status === 429) {
                            const rateLimitErr = new Error('El servicio de voz está saturado temporalmente (límite de solicitudes alcanzado). Intente nuevamente en unos segundos.');
                            rateLimitErr.status = 429;
                            throw rateLimitErr;
                        }
                        throw new Error(`Error al obtener fragmento TTS. Status: ${response.status}`);
                    }

                    const arrayBuffer = await response.arrayBuffer();
                    const buffer = Buffer.from(arrayBuffer);
                    setCachedChunk(cacheKey, buffer);
                    return buffer;
                })
            );
            buffers.push(...batchBuffers);
        }

        const finalBuffer = Buffer.concat(buffers);

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', 'attachment; filename="preparacion-teorica.mp3"');
        res.status(200).send(finalBuffer);

    } catch (error) {
        console.error('Error en TTS:', error);
        const statusCode = error?.status === 429 ? 429 : 500;
        res.status(statusCode).json({ error: error.message || 'Error Interno del Servidor' });
    }
}
