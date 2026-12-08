import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import storageService from '../services/storage/storageService';
import {
    createTtsController,
    getPreferredSpanishVoice,
    splitTextIntoChunks
} from '../services/audio/ttsService.js';
import { sanitizeRichHtml, extractPlainText } from '../utils/htmlSanitizer.js';
import { 
    Award, Bold, Italic, Underline, Highlighter, AlignLeft, AlignCenter, 
    AlignRight, AlignJustify, Save, FileText, Play 
} from 'lucide-react';

let pdfJsLoadPromise = null;

const loadPdfJs = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.reject(new Error("PDF.js requiere un entorno de navegador."));
    }
    if (window.pdfjsLib) {
        return Promise.resolve(window.pdfjsLib);
    }
    if (pdfJsLoadPromise) {
        return pdfJsLoadPromise;
    }

    pdfJsLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js';
        script.async = true;
        script.onload = () => {
            if (window.pdfjsLib) {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
                resolve(window.pdfjsLib);
            } else {
                script.remove();
                pdfJsLoadPromise = null;
                reject(new Error("No se pudo inicializar la librería PDF.js"));
            }
        };
        script.onerror = () => {
            script.remove();
            pdfJsLoadPromise = null;
            reject(new Error("No se pudo cargar la librería PDF.js"));
        };
        document.head.appendChild(script);
    });

    return pdfJsLoadPromise;
};

const cleanExtractedText = (text, pageNum, enableStrictFilters) => {
    if (!enableStrictFilters) return text;
    
    let lines = text.split('\n');
    lines = lines.filter(line => {
        const cleanLine = line.trim().toLowerCase();
        
        // 1. Omitir líneas vacías
        if (!cleanLine) return false;
        
        // 2. Eliminar encabezados específicos del manual oficial de Corrientes
        if (cleanLine.includes('manual de estudio') || 
            cleanLine.includes('aspirantes al cargo') || 
            cleanLine.includes('oficial de justicia') || 
            cleanLine.includes('módulo 3') || 
            cleanLine.includes('poder judicial')) {
            if (cleanLine.length < 120 && (cleanLine.includes('manual de estudio') || cleanLine.includes('provincia de corrientes') || cleanLine.includes('poder judicial'))) {
                return false;
            }
        }
        
        // 3. Eliminar subencabezados geográficos y fijos
        if (cleanLine === 'provincia de corrientes') return false;
        
        // 4. Eliminar números de página con formato (ej: "P.  7 0", "p. 70", "P. 7 1", "P. 10")
        if (/^p\.\s*[\d\s]+$/i.test(cleanLine) || /^p\s*[\d\s]+$/i.test(cleanLine)) return false;
        
        // 5. Eliminar la palabra "NOTAS" aislada (usualmente cabecera de bloques de notas)
        if (cleanLine === 'notas') return false;
        
        // 6. Eliminar texto de espacio para notas o cuadros vacíos
        if (cleanLine.includes('espacio para notas') || 
            cleanLine.includes('escriba sus notas') || 
            cleanLine.includes('notas de estudio')) return false;
            
        // 7. Eliminar marcas de agua repetitivas o líneas que solo tienen guiones/puntos separadores
        if (/^[-_.\s★*]+$/i.test(cleanLine)) return false;

        return true;
    });
    
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

const extractTextFromPdf = async (
    file,
    fromPage,
    toPage,
    enableFilters,
    marginsConfig = { differentOddEven: false, marginsAll: { top: 0, bottom: 0, left: 0, right: 0 } },
    options = {}
) => {
    const { isCancelled } = options;
    const from = Number(fromPage);
    const to = Number(toPage);

    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < 1 || from > to) {
        throw new Error("El rango de páginas es inválido: la página inicial debe ser menor o igual que la final.");
    }

    const pdfjsLib = await loadPdfJs();
    if (isCancelled?.()) {
        return { text: "", totalPages: 0, cancelled: true };
    }

    const arrayBuffer = await file.arrayBuffer();
    if (isCancelled?.()) {
        return { text: "", totalPages: 0, cancelled: true };
    }

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    if (isCancelled?.()) {
        return { text: "", totalPages: pdf.numPages, cancelled: true };
    }
    
    let fullText = "";
    const totalPages = pdf.numPages;
    const start = Math.max(1, Math.floor(from));
    const end = Math.min(totalPages, Math.floor(to));

    if (start > end) {
        throw new Error(`El rango de páginas excede el total del documento (${totalPages} páginas).`);
    }

    for (let pageNum = start; pageNum <= end; pageNum++) {
        if (isCancelled?.()) {
            return { text: fullText, totalPages, cancelled: true };
        }

        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        
        const pageMargins = !marginsConfig.differentOddEven 
            ? marginsConfig.marginsAll 
            : (pageNum % 2 === 1 ? marginsConfig.marginsOdd : marginsConfig.marginsEven);
        
        const viewport = page.getViewport({ scale: 1.0 });
        const pageWidth = viewport.width;
        const pageHeight = viewport.height;
        
        let lastY = null;
        let textLines = [];
        let currentLine = "";
        
        for (const item of textContent.items) {
            const x = item.transform[4];
            const y = item.transform[5];
            
            const topPct = ((pageHeight - y) / pageHeight) * 100;
            const bottomPct = (y / pageHeight) * 100;
            const leftPct = (x / pageWidth) * 100;
            const rightPct = ((pageWidth - x) / pageWidth) * 100;
            
            if (topPct < pageMargins.top || bottomPct < pageMargins.bottom || leftPct < pageMargins.left || rightPct < pageMargins.right) {
                continue;
            }
            
            if (lastY === null || Math.abs(y - lastY) < 5) {
                currentLine += (currentLine ? " " : "") + item.str;
            } else {
                if (currentLine.trim()) {
                    textLines.push(currentLine);
                }
                currentLine = item.str;
            }
            lastY = y;
        }
        if (currentLine.trim()) {
            textLines.push(currentLine);
        }
        
        const pageCleanedText = cleanExtractedText(textLines.join('\n'), pageNum, enableFilters);
        if (pageCleanedText) {
            fullText += (fullText ? "\n\n" : "") + pageCleanedText;
        }

        if (pageNum < end) {
            await yieldToMain();
        }
    }
    
    return { text: fullText, totalPages, cancelled: false };
};

const PreparacionTeorica = () => {
    const [text, setText] = useState('');
    const [debouncedText, setDebouncedText] = useState('');
    const [speed, setSpeed] = useState('1.0');
    const [engine, setEngine] = useState('system'); // 'neural' o 'system'
    const [playbackState, setPlaybackState] = useState('idle'); // 'idle' | 'playing' | 'paused' | 'generating'
    const [mp3Url, setMp3Url] = useState('');
    const [feedback, setFeedback] = useState({ message: '', type: 'status' });
    const [availableVoices, setAvailableVoices] = useState([]);

    const playing = playbackState === 'playing';
    const isGenerating = playbackState === 'generating';
    
    // PDF related states
    const [pdfFile, setPdfFile] = useState(null);
    const [pdfTotalPages, setPdfTotalPages] = useState(0);
    const [pdfFromPage, setPdfFromPage] = useState(1);
    const [pdfToPage, setPdfToPage] = useState(1);
    const [isExtracting, setIsExtracting] = useState(false);
    const [enableStrictFilters, setEnableStrictFilters] = useState(true);

    const audioRef = useRef(null);

    // PDF Margin and Document states
    const [pdfDoc, setPdfDoc] = useState(null);
    const [differentOddEven, setDifferentOddEven] = useState(false);
    const [marginsAll, setMarginsAll] = useState({ top: 10, bottom: 10, left: 5, right: 5 });
    const [marginsOdd, setMarginsOdd] = useState({ top: 10, bottom: 10, left: 5, right: 5 });
    const [marginsEven, setMarginsEven] = useState({ top: 10, bottom: 10, left: 5, right: 5 });
    
    // Audio Player tracking states
    const [audioCurrentTime, setAudioCurrentTime] = useState(0);
    const [audioDuration, setAudioDuration] = useState(0);
    const [localChunkIndex, setLocalChunkIndex] = useState(0);
    const [localTotalChunks, setLocalTotalChunks] = useState(0);

    const isMountedRef = useRef(true);
    const renderTaskRef = useRef(null);
    const ttsControllerRef = useRef(null);
    const canvasRef = useRef(null);
    const editorRef = useRef(null);

    // History and versions of theoretical texts
    const [activeTextId, setActiveTextId] = useState(null);
    const [rawSavedTexts, _setSavedTexts] = useState(() => {
        const initial = storageService.getTheoryHistory();
        return Array.isArray(initial) ? initial : [];
    });
    const savedTexts = useMemo(() => (
        Array.isArray(rawSavedTexts) ? rawSavedTexts : []
    ), [rawSavedTexts]);
    const setSavedTexts = (val) => {
        _setSavedTexts(prev => {
            const resolved = typeof val === 'function' ? val(prev) : val;
            return Array.isArray(resolved) ? resolved : (resolved ? [resolved] : []);
        });
    };

    const togglePlaybackRef = useRef(null);
    const [editorFontSize, setEditorFontSize] = useState('text-sm');

    const getTtsController = useCallback(() => {
        if (!ttsControllerRef.current) {
            ttsControllerRef.current = createTtsController({
                onChunkChange: (currentIdx, totalChunks) => {
                    if (!isMountedRef.current) return;
                    setLocalChunkIndex(currentIdx);
                    setLocalTotalChunks(totalChunks);
                },
                onStateChange: (nextState) => {
                    if (!isMountedRef.current) return;
                    setPlaybackState(nextState);
                },
                onError: (err) => {
                    if (!isMountedRef.current) return;
                    const msg = err instanceof Error ? err.message : String(err || 'Error de reproducción de voz.');
                    setFeedback({ message: msg, type: 'error' });
                }
            });
        }
        return ttsControllerRef.current;
    }, []);

    // Limpieza de controlador, utterances y Blob URLs al desmontar
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            const controller = ttsControllerRef.current;
            if (controller) {
                controller.stop();
                controller.setAudioElement(null);
                controller.revokeAudioUrl();
            }
            if (typeof window !== 'undefined' && window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    // Sincronizar referencia del elemento <audio> con el controlador TTS
    useEffect(() => {
        const controller = ttsControllerRef.current;
        if (!controller) return;
        if (mp3Url && audioRef.current) {
            controller.setAudioElement(audioRef.current);
        } else {
            controller.setAudioElement(null);
        }
    }, [mp3Url]);

    // Debounce (~180ms) para métricas derivadas del editor sin parsear DOM en cada tecla o frame
    useEffect(() => {
        const timerId = setTimeout(() => {
            setDebouncedText(text);
        }, 180);
        return () => clearTimeout(timerId);
    }, [text]);

    // Atajos de teclado para el reproductor de audio
    useEffect(() => {
        const handleKeyDown = (e) => {
            const activeEl = document.activeElement;
            const isEditing = activeEl === editorRef.current ||
                              activeEl?.isContentEditable ||
                              activeEl?.getAttribute?.('role') === 'textbox' ||
                              activeEl?.tagName === 'INPUT' ||
                              activeEl?.tagName === 'TEXTAREA' ||
                              activeEl?.tagName === 'SELECT' ||
                              activeEl?.tagName === 'BUTTON' ||
                              activeEl?.tagName === 'A';
            if (isEditing) return;

            if (e.code === 'Space') {
                e.preventDefault();
                togglePlaybackRef.current?.();
            } else if (e.code === 'ArrowLeft' && audioRef.current && mp3Url) {
                e.preventDefault();
                const nextTime = Math.max(0, audioRef.current.currentTime - 5);
                audioRef.current.currentTime = nextTime;
                setAudioCurrentTime(nextTime);
            } else if (e.code === 'ArrowRight' && audioRef.current && mp3Url) {
                e.preventDefault();
                const nextTime = Math.min(audioDuration || 9999, audioRef.current.currentTime + 5);
                audioRef.current.currentTime = nextTime;
                setAudioCurrentTime(nextTime);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [mp3Url, audioDuration]);

    // Sincronización segura del editor cuando el texto cambia desde PDF o Historial
    useEffect(() => {
        if (editorRef.current && document.activeElement !== editorRef.current) {
            const safeHtml = sanitizeRichHtml(text || '');
            if (editorRef.current.innerHTML !== safeHtml) {
                editorRef.current.innerHTML = safeHtml;
            }
        }
    }, [text]);

    // Cargar voces del sistema
    useEffect(() => {
        if (typeof window === 'undefined' || !window.speechSynthesis) return undefined;
        const updateVoices = () => {
            setAvailableVoices(window.speechSynthesis.getVoices() || []);
        };
        updateVoices();
        if (typeof window.speechSynthesis.addEventListener === 'function') {
            window.speechSynthesis.addEventListener('voiceschanged', updateVoices);
        } else {
            window.speechSynthesis.onvoiceschanged = updateVoices;
        }
        return () => {
            if (typeof window.speechSynthesis.removeEventListener === 'function') {
                window.speechSynthesis.removeEventListener('voiceschanged', updateVoices);
            } else if (window.speechSynthesis.onvoiceschanged === updateVoices) {
                window.speechSynthesis.onvoiceschanged = null;
            }
        };
    }, []);

    const activeVoice = useMemo(() => {
        return getPreferredSpanishVoice(availableVoices);
    }, [availableVoices]);

    const maxCharacters = useMemo(() => {
        return engine === 'system' ? 100000 : 15000;
    }, [engine]);

    const plainText = useMemo(() => {
        return extractPlainText(debouncedText);
    }, [debouncedText]);

    // Calcular palabras e info del texto
    const wordCount = useMemo(() => {
        return plainText ? plainText.split(/\s+/).length : 0;
    }, [plainText]);

    const estimatedDuration = useMemo(() => {
        const totalSeconds = Math.round((wordCount / 130) * 60);
        const m = Math.floor(totalSeconds / 60);
        const s = totalSeconds % 60;
        return `${m}m ${s}s`;
    }, [wordCount]);

    const savedTextPreviews = useMemo(() => {
        return savedTexts.map((item) => extractPlainText(item.content || ''));
    }, [savedTexts]);

    const handlePdfFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setPdfFile(file);
        setIsExtracting(true);
        setFeedback({ message: '', type: 'status' });
        
        try {
            const pdfjsLib = await loadPdfJs();
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            if (!isMountedRef.current) return;
            setPdfDoc(pdf);
            setPdfTotalPages(pdf.numPages);
            setPdfFromPage(1);
            setPdfToPage(Math.min(pdf.numPages, 3)); // Por defecto procesa las primeras 3 páginas
        } catch (err) {
            console.error(err);
            if (!isMountedRef.current) return;
            setFeedback({
                message: "No se pudo cargar el archivo PDF. Asegúrate de que sea un archivo válido.",
                type: 'error'
            });
            setPdfFile(null);
            setPdfTotalPages(0);
            setPdfDoc(null);
        } finally {
            if (isMountedRef.current) {
                setIsExtracting(false);
            }
        }
    };

    const handleExtractPdfText = async () => {
        if (!pdfFile) return;

        if (pdfFromPage > pdfToPage) {
            setFeedback({
                message: `El rango de páginas es inválido: "Desde Pág" (${pdfFromPage}) no puede ser mayor que "hasta" (${pdfToPage}).`,
                type: 'error'
            });
            return;
        }

        setIsExtracting(true);
        setFeedback({ message: '', type: 'status' });
        
        try {
            const result = await extractTextFromPdf(
                pdfFile, 
                pdfFromPage, 
                pdfToPage, 
                enableStrictFilters, 
                { differentOddEven, marginsAll, marginsOdd, marginsEven },
                { isCancelled: () => !isMountedRef.current }
            );
            if (result.cancelled || !isMountedRef.current) return;

            const safeExtracted = sanitizeRichHtml(result.text.substring(0, 100000));
            setText(safeExtracted);
            setFeedback({
                message: `Texto extraído exitosamente de las páginas ${pdfFromPage} a la ${pdfToPage}. Se importaron ${result.text.length.toLocaleString('es-AR')} caracteres.`,
                type: 'status'
            });
        } catch (err) {
            console.error(err);
            if (!isMountedRef.current) return;
            setFeedback({
                message: err instanceof Error && err.message ? err.message : "Ocurrió un error al extraer el texto del PDF. Intenta de nuevo.",
                type: 'error'
            });
        } finally {
            if (isMountedRef.current) {
                setIsExtracting(false);
            }
        }
    };

    const speakWithLocalVoice = async (plainTextToSpeak, fallbackPrefixMessage = '') => {
        const controller = getTtsController();
        controller.setAudioElement(null);
        controller.revokeAudioUrl();
        setMp3Url('');
        setAudioCurrentTime(0);
        setAudioDuration(0);
        controller.setVoice(activeVoice);
        try {
            await controller.speak(plainTextToSpeak, parseFloat(speed) || 1.0);
        } catch (speakErr) {
            console.error("Error en síntesis de voz local:", speakErr);
            if (!isMountedRef.current) return;
            setPlaybackState('idle');
            const localMsg = speakErr instanceof Error && speakErr.message
                ? speakErr.message
                : "La síntesis de voz local no está disponible en este navegador.";
            setFeedback({
                message: fallbackPrefixMessage ? `${fallbackPrefixMessage} (${localMsg})` : localMsg,
                type: 'error'
            });
        }
    };

    const handleGenerate = async () => {
        const plainTextToSpeak = extractPlainText(text);
        const chunks = splitTextIntoChunks(plainTextToSpeak, 180);
        if (!plainTextToSpeak || chunks.length === 0) return;

        const controller = getTtsController();
        controller.stop();
        controller.setAudioElement(null);
        setFeedback({ message: '', type: 'status' });

        if (engine === 'neural') {
            if (plainTextToSpeak.length > 15000) {
                setFeedback({
                    message: "Para la voz neuronal, el texto no debe superar los 15.000 caracteres debido a limitaciones de carga del servidor. Reduce el texto o utiliza la Voz Local del Navegador.",
                    type: 'error'
                });
                return;
            }
            try {
                const url = await controller.generateMp3(plainTextToSpeak, speed);
                if (!isMountedRef.current) return;

                setAudioCurrentTime(0);
                setAudioDuration(0);
                setMp3Url(url);
                setPlaybackState('playing');
                
                setTimeout(() => {
                    if (!isMountedRef.current || !audioRef.current) return;
                    controller.setAudioElement(audioRef.current);
                    audioRef.current.playbackRate = parseFloat(speed) || 1.0;
                    audioRef.current.play().catch((err) => {
                        console.error("Playback error:", err);
                        if (isMountedRef.current) {
                            setPlaybackState('idle');
                        }
                    });
                }, 50);
            } catch (e) {
                console.warn("Error con TTS de Vercel. Redireccionando a síntesis local:", e);
                if (!isMountedRef.current) return;

                const serverErrorMsg = e instanceof Error && e.message
                    ? e.message
                    : "El servidor de voz no está respondiendo";

                setFeedback({
                    message: `No se pudo generar el audio neuronal (${serverErrorMsg}). Se activó la voz local de tu dispositivo como respaldo; la descarga de MP3 no está disponible en este modo.`,
                    type: 'error'
                });
                await speakWithLocalVoice(
                    plainTextToSpeak,
                    `No se pudo generar el audio neuronal (${serverErrorMsg}) ni iniciar la voz local`
                );
            }
        } else {
            await speakWithLocalVoice(plainTextToSpeak);
        }
    };

    const togglePlayback = () => {
        const controller = getTtsController();

        if (mp3Url && audioRef.current) {
            const audio = audioRef.current;
            controller.setAudioElement(audio);
            if (playbackState === 'playing') {
                audio.pause();
                setPlaybackState('paused');
            } else {
                audio.playbackRate = parseFloat(speed) || 1.0;
                audio.play().catch((err) => console.error(err));
                setPlaybackState('playing');
            }
            return;
        }

        if (typeof window !== 'undefined' && window.speechSynthesis) {
            if (playbackState === 'playing') {
                controller.pause();
            } else if (playbackState === 'paused') {
                controller.resume();
            } else {
                const plainToSpeak = extractPlainText(text);
                if (!plainToSpeak) return;
                controller.setAudioElement(null);
                controller.setVoice(activeVoice);
                controller.speak(plainToSpeak, parseFloat(speed) || 1.0).catch((err) => {
                    if (!isMountedRef.current) return;
                    setPlaybackState('idle');
                    setFeedback({
                        message: err instanceof Error ? err.message : String(err),
                        type: 'error'
                    });
                });
            }
        }
    };

    useEffect(() => {
        togglePlaybackRef.current = togglePlayback;
    });

    const stopPlayback = () => {
        const controller = getTtsController();
        controller.stop();
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
        }
        setPlaybackState('idle');
        setLocalChunkIndex(0);
        setAudioCurrentTime(0);
    };

    const loadSampleText = () => {
        setText("Manual de Oficial de Justicia - Parte General. Acdo. 08/22 punto 31º - Anexo II. Régimen de Gestión Electrónica Capitulo 5, Articulos 27, 28 y 29. El presente acuerdo regula el envío de notificaciones y la firma digital obligatoria de todas las partes firmantes en los expedientes digitales de la provincia. La implementación de la plataforma Bus Federal de Justicia permitirá la comunicación y el intercambio ágil y seguro de documental, de forma electrónica, entre todos los organismos integrados a dicha plataforma, sin necesidad de establecer canales individuales, evitando así múltiples desarrollos redundantes, brindando seguridad transaccional.");
    };

    // Renderizado de página PDF con cancelación de tarea previa
    useEffect(() => {
        if (!pdfDoc || !canvasRef.current) return;
        let active = true;

        const render = async () => {
            if (renderTaskRef.current) {
                try {
                    renderTaskRef.current.cancel();
                } catch {
                    // Ignorar errores al cancelar tarea previa
                }
                renderTaskRef.current = null;
            }

            try {
                const pageNum = Math.min(Math.max(1, pdfFromPage), pdfTotalPages || 1);
                const page = await pdfDoc.getPage(pageNum);
                if (!active || !canvasRef.current) return;
                
                const canvas = canvasRef.current;
                const context = canvas.getContext('2d');
                
                const viewport = page.getViewport({ scale: 1.0 });
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                
                const renderTask = page.render({
                    canvasContext: context,
                    viewport: viewport
                });
                renderTaskRef.current = renderTask;

                await renderTask.promise;
                if (renderTaskRef.current === renderTask) {
                    renderTaskRef.current = null;
                }
            } catch (e) {
                if (e?.name !== 'RenderingCancelledException') {
                    console.error("Error rendering PDF page preview:", e);
                }
            }
        };
        
        render();
        return () => {
            active = false;
            if (renderTaskRef.current) {
                try {
                    renderTaskRef.current.cancel();
                } catch {
                    // Ignorar errores al cancelar renderizado al desmontar
                }
                renderTaskRef.current = null;
            }
        };
    }, [pdfDoc, pdfFromPage, pdfTotalPages]);

    const getCurrentMarginsForPage = (pageNum) => {
        if (!differentOddEven) return marginsAll;
        return (pageNum % 2 === 1) ? marginsOdd : marginsEven;
    };
    
    const currentMargins = getCurrentMarginsForPage(pdfFromPage);

    const handleMarginChange = (key, val) => {
        if (!differentOddEven) {
            setMarginsAll(prev => ({ ...prev, [key]: val }));
        } else {
            if (pdfFromPage % 2 === 1) {
                setMarginsOdd(prev => ({ ...prev, [key]: val }));
            } else {
                setMarginsEven(prev => ({ ...prev, [key]: val }));
            }
        }
    };

    const formatAudioTime = (seconds) => {
        if (isNaN(seconds) || seconds === null) return "0:00";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const displayCurrentTime = mp3Url ? audioCurrentTime : (localTotalChunks > 0 ? (localChunkIndex / localTotalChunks) * (wordCount / 130) * 60 : 0);
    const displayDuration = mp3Url ? audioDuration : (wordCount / 130) * 60;
    const displayProgressValue = mp3Url ? audioCurrentTime : localChunkIndex;
    const displayProgressMax = mp3Url ? audioDuration : localTotalChunks;

    const seekAudioTo = (newTime) => {
        if (!mp3Url || !audioRef.current) return;
        const max = displayProgressMax || 0;
        const clamped = max > 0 ? Math.max(0, Math.min(max, newTime)) : Math.max(0, newTime);
        setAudioCurrentTime(clamped);
        audioRef.current.currentTime = clamped;
    };

    const handleProgressBarClick = (e) => {
        if (!mp3Url) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width || 1;
        const max = displayProgressMax || 100;
        seekAudioTo((clickX / width) * max);
    };

    const handleProgressBarKeyDown = (e) => {
        if (!mp3Url || !audioRef.current) return;
        const max = displayProgressMax || 0;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            seekAudioTo(audioRef.current.currentTime - 5);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            seekAudioTo(audioRef.current.currentTime + 5);
        } else if (e.key === 'Home') {
            e.preventDefault();
            e.stopPropagation();
            seekAudioTo(0);
        } else if (e.key === 'End' && max > 0) {
            e.preventDefault();
            e.stopPropagation();
            seekAudioTo(max);
        }
    };

    const execFormat = (command, value = null) => {
        document.execCommand(command, false, value);
        if (editorRef.current) {
            setText(sanitizeRichHtml(editorRef.current.innerHTML));
        }
    };

    const handleEditorInput = (e) => {
        setText(sanitizeRichHtml(e.currentTarget.innerHTML));
    };

    const insertSafeHtmlAtCursor = (safeHtml) => {
        const selection = window.getSelection?.();
        if (selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            range.deleteContents();
            const fragment = range.createContextualFragment(safeHtml);
            const lastNode = fragment.lastChild;
            range.insertNode(fragment);
            if (lastNode) {
                range.setStartAfter(lastNode);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        }
    };

    const handleEditorPaste = (e) => {
        e.preventDefault();
        const clipboardData = e.clipboardData || window.clipboardData;
        if (!clipboardData || !editorRef.current) return;

        const pastedHtml = clipboardData.getData('text/html');
        const pastedText = clipboardData.getData('text/plain');

        if (pastedHtml) {
            const cleanHtml = sanitizeRichHtml(pastedHtml);
            if (cleanHtml) {
                const inserted = typeof document.execCommand === 'function'
                    ? document.execCommand('insertHTML', false, cleanHtml)
                    : false;
                if (!inserted) {
                    insertSafeHtmlAtCursor(cleanHtml);
                }
            }
        } else if (pastedText) {
            const inserted = typeof document.execCommand === 'function'
                ? document.execCommand('insertText', false, pastedText)
                : false;
            if (!inserted) {
                const selection = window.getSelection?.();
                if (selection && selection.rangeCount > 0) {
                    const range = selection.getRangeAt(0);
                    range.deleteContents();
                    const textNode = document.createTextNode(pastedText);
                    range.insertNode(textNode);
                    range.setStartAfter(textNode);
                    range.collapse(true);
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            }
        }

        setText(sanitizeRichHtml(editorRef.current.innerHTML));
    };

    const handleSaveText = () => {
        const cleanContent = sanitizeRichHtml(text);
        const plain = extractPlainText(cleanContent).trim();
        if (!plain) {
            setFeedback({ message: "No hay contenido para guardar.", type: 'error' });
            return;
        }

        let defaultTitle = pdfFile ? pdfFile.name : "";
        if (defaultTitle && pdfFromPage && pdfToPage) {
            defaultTitle += ` (Pág ${pdfFromPage}-${pdfToPage})`;
        } else {
            defaultTitle = plain.substring(0, 30) + (plain.length > 30 ? "..." : "");
        }

        const title = window.prompt("Ingrese un título para guardar el texto:", defaultTitle);
        if (title === null) return; // Cancelled

        const timestamp = new Date().toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        if (activeTextId) {
            const overwrite = window.confirm("¿Deseas sobreescribir el texto seleccionado en el historial? (Mantiene esta como la última versión correcta)");
            if (overwrite) {
                const updatedList = storageService.saveTheoryNote({
                    id: activeTextId,
                    title: title || 'Sin Título',
                    content: cleanContent,
                    timestamp
                });
                setSavedTexts(updatedList);
                setFeedback({
                    message: `Texto "${title || 'Sin Título'}" actualizado en el historial.`,
                    type: 'status'
                });
                return;
            }
        }

        const newId = typeof storageService.generateTheoryNoteId === 'function'
            ? storageService.generateTheoryNoteId(savedTexts)
            : String(Math.max(Date.now(), ...savedTexts.map((n) => Number(n?.id) || 0)) + 1);
        const updatedList = storageService.saveTheoryNote({
            id: newId,
            title: title || "Texto sin título",
            content: cleanContent,
            timestamp
        });
        setSavedTexts(updatedList);
        setActiveTextId(newId);
        setFeedback({
            message: `Texto "${title || "Texto sin título"}" guardado en el historial.`,
            type: 'status'
        });
    };

    return (
        <div className="w-full space-y-8">
            <style>{`
                @keyframes equalize {
                    0% { height: 15%; }
                    50% { height: 100%; }
                    100% { height: 15%; }
                }
                .equalizer-bar {
                    animation: equalize 0.8s ease-in-out infinite;
                }
                @media (prefers-reduced-motion: reduce) {
                    .equalizer-bar {
                        animation: none;
                    }
                }
                [contenteditable]:empty:before {
                    content: attr(placeholder);
                    color: #9ca3af;
                    pointer-events: none;
                    display: block;
                }
            `}</style>

            <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-200">
                <h2 className="text-2xl font-bold text-[#002B5C] mb-4 flex items-center">
                    <Award className="w-6 h-6 mr-2" /> Preparación Teórica - Generador de Audio de Estudio
                </h2>
                <p className="text-gray-600 text-sm mb-6">
                    Pega tus apuntes o sube un PDF del manual oficial de la provincia de Corrientes. El sistema extraerá el texto, aplicará filtros de limpieza estricta y lo convertirá a voz con acento argentino.
                </p>

                <div className="space-y-6">
                    {/* Panel de Carga de PDF */}
                    <div className="p-4 bg-slate-50 border border-gray-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-inner">
                        <div className="flex-1">
                            <span className="block text-sm font-semibold text-gray-800">📁 Extraer texto desde un PDF oficial:</span>
                            <span className="block text-xs text-gray-500 mt-0.5">Sube tu manual de estudio para extraer páginas seleccionadas automáticamente.</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="bg-white border border-gray-300 hover:border-gray-400 text-gray-700 font-semibold px-4 py-2.5 rounded cursor-pointer transition text-xs shadow-sm flex items-center">
                                <span>{pdfFile ? pdfFile.name : "Seleccionar PDF"}</span>
                                <input 
                                    type="file" 
                                    accept=".pdf" 
                                    className="hidden" 
                                    onChange={handlePdfFileChange}
                                />
                            </label>
                            {pdfFile && (
                                <>
                                    <div className="flex items-center space-x-1.5 text-xs text-gray-600">
                                        <span>Desde Pág:</span>
                                        <input 
                                            type="number" 
                                            min="1" 
                                            max={pdfTotalPages || 999}
                                            className="w-14 p-1.5 border rounded text-center" 
                                            value={pdfFromPage} 
                                            onChange={(e) => setPdfFromPage(Math.max(1, Number(e.target.value)))}
                                        />
                                        <span>hasta:</span>
                                        <input 
                                            type="number" 
                                            min="1" 
                                            max={pdfTotalPages || 999}
                                            className="w-14 p-1.5 border rounded text-center" 
                                            value={pdfToPage} 
                                            onChange={(e) => setPdfToPage(Math.max(1, Number(e.target.value)))}
                                        />
                                        {pdfTotalPages && <span className="text-[10px] text-gray-400">(de {pdfTotalPages})</span>}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Previsualizador de márgenes PDF */}
                    {pdfFile && pdfDoc && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {/* Columna Izquierda: Canvas Preview con Overlay */}
                            <div className="flex flex-col items-center">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 text-center">
                                    Vista Previa (Pág. {pdfFromPage})
                                </h4>
                                <div className="relative border rounded shadow bg-white max-w-full overflow-hidden flex justify-center items-center">
                                    <canvas ref={canvasRef} className="max-w-full" style={{ maxHeight: '420px', width: 'auto', height: 'auto' }} />
                                    
                                    {/* Guías de márgenes */}
                                    <div 
                                        className="absolute left-0 right-0 border-t border-dashed border-red-500 pointer-events-none w-full" 
                                        style={{ top: `${currentMargins.top}%` }}
                                    />
                                    <div 
                                        className="absolute left-0 right-0 border-b border-dashed border-red-500 pointer-events-none w-full" 
                                        style={{ bottom: `${currentMargins.bottom}%` }}
                                    />
                                    <div 
                                        className="absolute top-0 bottom-0 border-l border-dashed border-red-500 pointer-events-none h-full" 
                                        style={{ left: `${currentMargins.left}%` }}
                                    />
                                    <div 
                                        className="absolute top-0 bottom-0 border-r border-dashed border-red-500 pointer-events-none h-full" 
                                        style={{ right: `${currentMargins.right}%` }}
                                    />
                                    
                                    {/* Zona de exclusión (Sombreado exterior) */}
                                    <div className="absolute top-0 left-0 right-0 bg-red-500/10 pointer-events-none w-full" style={{ height: `${currentMargins.top}%` }} />
                                    <div className="absolute bottom-0 left-0 right-0 bg-red-500/10 pointer-events-none w-full" style={{ height: `${currentMargins.bottom}%` }} />
                                    <div className="absolute top-0 bottom-0 left-0 bg-red-500/10 pointer-events-none h-full" style={{ width: `${currentMargins.left}%` }} />
                                    <div className="absolute top-0 bottom-0 right-0 bg-red-500/10 pointer-events-none h-full" style={{ width: `${currentMargins.right}%` }} />
                                </div>
                                <span className="text-[10px] text-slate-400 mt-2 text-center">
                                    Las áreas sombreadas en rojo se excluirán del texto extraído.
                                </span>
                            </div>

                            {/* Columna Derecha: Configuración de Márgenes */}
                            <div className="flex flex-col justify-between space-y-4">
                                <div>
                                    <span className="block text-sm font-semibold text-slate-800 mb-1">📐 Reglas de Márgenes de Extracción:</span>
                                    <span className="block text-xs text-slate-500 mb-4">Ajusta los porcentajes de exclusión para ignorar encabezados, pies de página o márgenes laterales.</span>
                                    
                                    <div className="flex items-center space-x-3 mb-6 bg-white p-3 border rounded-lg">
                                        <input 
                                            type="checkbox" 
                                            id="diffOddEven"
                                            className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                                            checked={differentOddEven}
                                            onChange={(e) => setDifferentOddEven(e.target.checked)}
                                        />
                                        <label htmlFor="diffOddEven" className="text-xs text-slate-700 font-semibold cursor-pointer select-none">
                                            Márgenes diferentes para páginas pares e impares
                                        </label>
                                    </div>

                                    {differentOddEven && (
                                        <div className="mb-4 text-xs font-bold px-3 py-1.5 rounded-full inline-block bg-blue-100 text-blue-800">
                                            Ajustando márgenes de páginas {pdfFromPage % 2 === 1 ? 'IMPARES (1, 3, ...)' : 'PARES (2, 4, ...)'}
                                        </div>
                                    )}

                                    <div className="space-y-4 bg-white p-4 border rounded-xl shadow-inner">
                                        <div>
                                            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                                                <span>Margen Superior:</span>
                                                <span className="font-mono text-red-600">{currentMargins.top}%</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="45" step="1"
                                                className="w-full accent-red-500 h-1.5 rounded bg-slate-200 cursor-pointer"
                                                value={currentMargins.top}
                                                onChange={(e) => handleMarginChange('top', Number(e.target.value))}
                                            />
                                        </div>

                                        <div>
                                            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                                                <span>Margen Inferior:</span>
                                                <span className="font-mono text-red-600">{currentMargins.bottom}%</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="45" step="1"
                                                className="w-full accent-red-500 h-1.5 rounded bg-slate-200 cursor-pointer"
                                                value={currentMargins.bottom}
                                                onChange={(e) => handleMarginChange('bottom', Number(e.target.value))}
                                            />
                                        </div>

                                        <div>
                                            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                                                <span>Margen Izquierdo:</span>
                                                <span className="font-mono text-red-600">{currentMargins.left}%</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="35" step="1"
                                                className="w-full accent-red-500 h-1.5 rounded bg-slate-200 cursor-pointer"
                                                value={currentMargins.left}
                                                onChange={(e) => handleMarginChange('left', Number(e.target.value))}
                                            />
                                        </div>

                                        <div>
                                            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                                                <span>Margen Derecho:</span>
                                                <span className="font-mono text-red-600">{currentMargins.right}%</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="35" step="1"
                                                className="w-full accent-red-500 h-1.5 rounded bg-slate-200 cursor-pointer"
                                                value={currentMargins.right}
                                                onChange={(e) => handleMarginChange('right', Number(e.target.value))}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
                                    <span>Páginas a extraer: {pdfFromPage} a {pdfToPage}</span>
                                    <button 
                                        type="button"
                                        onClick={handleExtractPdfText}
                                        disabled={isExtracting}
                                        aria-label="Aplicar márgenes y extraer texto del PDF"
                                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-lg transition shadow disabled:bg-slate-300 disabled:cursor-not-allowed"
                                    >
                                        {isExtracting ? "Procesando..." : "Aplicar y Extraer Texto"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Checkbox Filtros Exclusión Estricta */}
                    <div className="flex items-start space-x-3 bg-blue-50/50 p-4 border border-blue-100 rounded-lg">
                        <input 
                            type="checkbox" 
                            id="strictFilters"
                            className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                            checked={enableStrictFilters}
                            onChange={(e) => setEnableStrictFilters(e.target.checked)}
                        />
                        <label htmlFor="strictFilters" className="text-xs text-gray-700 font-medium cursor-pointer select-none leading-relaxed">
                            <strong>Filtros de limpieza del texto (exclusión estricta)</strong>: Al extraer del PDF, elimina automáticamente los encabezados repetitivos del manual de oficiales, números de página (ej. <i>"P. 70"</i>), pies de página, títulos aislados de <i>"NOTAS"</i>, cuadros en blanco y marcas de agua. Esto evita que la voz lea metadatos repetitivos en cada cambio de página.
                        </label>
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label id="teoria-editor-label" htmlFor="teoria-editor" className="text-sm font-semibold text-gray-700">Texto Teórico a Procesar:</label>
                            <div className="flex items-center space-x-4">
                                <button 
                                    type="button"
                                    onClick={loadSampleText}
                                    aria-label="Cargar ejemplo del manual"
                                    className="text-xs text-blue-600 hover:underline font-semibold"
                                >
                                    Cargar Ejemplo del Manual
                                </button>
                            </div>
                        </div>

                        {/* Barra de Herramientas de Formato */}
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-100 border border-slate-300 border-b-0 rounded-t-lg shadow-sm">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button 
                                    type="button"
                                    onClick={() => execFormat('bold')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Negrita"
                                    aria-label="Negrita"
                                >
                                    <Bold size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('italic')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Cursiva"
                                    aria-label="Cursiva"
                                >
                                    <Italic size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('underline')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Subrayado"
                                    aria-label="Subrayado"
                                >
                                    <Underline size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('backColor', '#fef08a')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Resaltar Amarillo"
                                    aria-label="Resaltar en amarillo"
                                >
                                    <Highlighter size={16} className="text-yellow-600" />
                                </button>

                                <div className="w-px h-6 bg-slate-300 mx-1.5"></div>

                                <button 
                                    type="button"
                                    onClick={() => execFormat('justifyLeft')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Alinear Izquierda"
                                    aria-label="Alinear a la izquierda"
                                >
                                    <AlignLeft size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('justifyCenter')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Centrar"
                                    aria-label="Centrar texto"
                                >
                                    <AlignCenter size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('justifyRight')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Alinear Derecha"
                                    aria-label="Alinear a la derecha"
                                >
                                    <AlignRight size={16} />
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => execFormat('justifyFull')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Justificar"
                                    aria-label="Justificar texto"
                                >
                                    <AlignJustify size={16} />
                                </button>
                                <div className="w-px h-6 bg-slate-200 mx-1"></div>
                                <button 
                                    type="button"
                                    onClick={() => setEditorFontSize(prev => prev === 'text-lg' ? 'text-base' : prev === 'text-base' ? 'text-sm' : 'text-xs')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 font-bold text-xs shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Reducir tamaño de letra"
                                    aria-label="Reducir tamaño de letra"
                                >
                                    A-
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => setEditorFontSize(prev => prev === 'text-xs' ? 'text-sm' : prev === 'text-sm' ? 'text-base' : 'text-lg')} 
                                    className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 font-bold text-xs shadow-sm flex items-center justify-center transition-colors min-w-[32px] h-8" 
                                    title="Agrandar tamaño de letra"
                                    aria-label="Agrandar tamaño de letra"
                                >
                                    A+
                                </button>
                            </div>
                            
                            <button 
                                type="button"
                                onClick={handleSaveText}
                                aria-label="Guardar apuntes en el historial"
                                className="bg-[#002B5C] hover:bg-blue-900 text-white font-bold py-1.5 px-3.5 rounded text-xs flex items-center transition shadow-sm h-8 cursor-pointer"
                            >
                                <Save size={14} className="mr-1.5" /> Guardar en Historial
                            </button>
                        </div>

                        {/* Editor de Texto Enriquecido */}
                        <div 
                            id="teoria-editor"
                            ref={editorRef}
                            role="textbox"
                            aria-multiline="true"
                            aria-labelledby="teoria-editor-label"
                            contentEditable={true}
                            onInput={handleEditorInput}
                            onPaste={handleEditorPaste}
                            className={`w-full h-64 p-4 border border-gray-300 rounded-b-lg focus:outline-none focus:ring-2 focus:ring-[#002B5C] focus:border-transparent font-sans text-gray-800 leading-relaxed ${editorFontSize} overflow-y-auto bg-white shadow-inner`}
                            placeholder="El texto extraído aparecerá aquí. También puedes pegar tu propio texto directamente y darle formato..."
                            style={{ minHeight: '16rem' }}
                        />

                        <div className="flex justify-between text-xs text-gray-400 mt-1 select-none">
                            <span className={plainText.length > maxCharacters ? "text-red-500 font-bold" : "text-gray-400"}>
                                {plainText.length.toLocaleString('es-AR')} / {maxCharacters.toLocaleString('es-AR')} caracteres
                            </span>
                            <span>{wordCount.toLocaleString('es-AR')} palabras | Duración estimada: {estimatedDuration}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Velocidad de Lectura:</label>
                            <select 
                                className="w-full p-3 border border-gray-300 rounded focus:ring-2 focus:ring-[#002B5C] text-sm"
                                value={speed}
                                onChange={(e) => setSpeed(e.target.value)}
                            >
                                <option value="0.8">0.8x - Lenta</option>
                                <option value="1.0">1.0x - Normal</option>
                                <option value="1.2">1.2x - Rápida</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Motor de Voz:</label>
                            <select 
                                className="w-full p-3 border border-gray-300 rounded focus:ring-2 focus:ring-[#002B5C] text-sm"
                                value={engine}
                                onChange={(e) => setEngine(e.target.value)}
                            >
                                <option value="neural">Voz Neuronal Argentina (Descargar MP3)</option>
                                <option value="system">Voz Local del Navegador (Instantánea)</option>
                            </select>
                        </div>

                        <div className="flex flex-col justify-end">
                            <button 
                                type="button"
                                onClick={handleGenerate}
                                disabled={isGenerating || isExtracting || !text.trim()}
                                aria-label="Generar audio para estudio"
                                className="w-full bg-[#002B5C] hover:bg-blue-900 text-white font-bold py-3.5 px-6 rounded-lg text-sm flex justify-center items-center transition-colors shadow disabled:bg-gray-300 disabled:cursor-not-allowed"
                            >
                                {isGenerating ? (
                                    <>
                                        <svg className="motion-safe:animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                        Procesando Audio...
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-4 h-4 mr-2" /> Generar Audio para Estudio
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {feedback.message && (
                        <div
                            role={feedback.type === 'error' ? 'alert' : 'status'}
                            aria-live="polite"
                            className={`p-4 border rounded text-xs leading-relaxed shadow-sm ${
                                feedback.type === 'error'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}
                        >
                            {feedback.message}
                        </div>
                    )}
                </div>
            </div>

            {/* Custom Audio Player Card */}
            {(mp3Url || playing || playbackState === 'paused') && (
                <div className="bg-gradient-to-r from-[#001f40] to-[#002B5C] p-6 rounded-2xl shadow-lg border border-[#002B5C] text-white flex flex-col space-y-4">
                    <div className="flex flex-col md:flex-row items-center justify-between space-y-4 md:space-y-0">
                        <div className="flex items-center space-x-6">
                            <div className="p-4 bg-white/10 rounded-full backdrop-blur-sm border border-white/10">
                                {playing ? (
                                    <div className="flex items-end justify-center space-x-1 w-8 h-8">
                                        {[...Array(5)].map((_, i) => (
                                            <div 
                                                key={i} 
                                                className="w-1 bg-yellow-400 rounded-full equalizer-bar" 
                                                style={{ 
                                                    animationDelay: `${i * 0.1}s`,
                                                    animationDuration: `${0.5 + (i % 2) * 0.2}s`,
                                                    height: '30%'
                                                }}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <Award className="w-8 h-8 text-yellow-400" />
                                )}
                            </div>
                            <div>
                                <h3 className="font-bold text-lg">Reproductor de Audio de Estudio</h3>
                                <p className="text-xs text-gray-300 mt-1">
                                    {mp3Url ? "Voz Neuronal Argentina - Archivo MP3 de Alta Calidad" : `Voz Local del Navegador: ${activeVoice ? activeVoice.name : 'Español'}`}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center space-x-4">
                            <button 
                                type="button"
                                onClick={togglePlayback}
                                aria-label={playing ? "Pausar reproducción de audio" : "Reproducir audio"}
                                className="bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-bold px-6 py-2.5 rounded-full text-sm flex items-center transition-colors shadow"
                            >
                                {playing ? "PAUSAR" : "REPRODUCIR"}
                            </button>
                            <button 
                                type="button"
                                onClick={stopPlayback}
                                aria-label="Detener reproducción de audio"
                                className="bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold px-5 py-2.5 rounded-full text-sm transition-colors"
                            >
                                DETENER
                            </button>
                            {mp3Url && (
                                <a 
                                    href={mp3Url} 
                                    download="preparacion-teorica.mp3"
                                    className="bg-green-600 hover:bg-green-700 text-white font-bold px-6 py-2.5 rounded-full text-sm flex items-center transition-colors shadow border border-green-500"
                                >
                                    DESCARGAR MP3
                                </a>
                            )}
                        </div>
                    </div>

                    {/* Progress Bar & Seek Slider */}
                    <div className="flex items-center space-x-4 w-full bg-black/20 p-3 rounded-lg border border-white/5">
                        <span className="text-xs font-mono select-none tabular-nums">{formatAudioTime(displayCurrentTime)}</span>
                        
                        <div 
                            role="slider"
                            tabIndex={0}
                            aria-label="Progreso de reproducción de audio"
                            aria-valuemin={0}
                            aria-valuemax={Math.max(1, Math.round(displayProgressMax || 100))}
                            aria-valuenow={Math.round(displayProgressValue || 0)}
                            aria-valuetext={`${formatAudioTime(displayCurrentTime)} de ${formatAudioTime(displayDuration)}`}
                            aria-disabled={!mp3Url}
                            onClick={handleProgressBarClick} 
                            onKeyDown={handleProgressBarKeyDown}
                            className={`group relative flex-1 h-2 bg-white/20 rounded-full flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ${mp3Url ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'}`}
                        >
                            <div 
                                className="absolute top-0 left-0 h-full bg-yellow-400 rounded-full" 
                                style={{ width: `${(displayProgressValue / (displayProgressMax || 100)) * 100}%` }}
                            ></div>
                            <div 
                                className="absolute w-3.5 h-3.5 bg-white rounded-full shadow border-2 border-yellow-400 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" 
                                style={{ left: `${(displayProgressValue / (displayProgressMax || 100)) * 100}%` }}
                            ></div>
                        </div>
                        
                        <span className="text-xs font-mono select-none tabular-nums">{formatAudioTime(displayDuration)}</span>
                    </div>
                </div>
            )}

            {mp3Url && (
                <audio 
                    ref={audioRef} 
                    src={mp3Url} 
                    onEnded={() => setPlaybackState('idle')} 
                    onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration)}
                    style={{ display: 'none' }}
                />
            )}

            {/* Historial de Apuntes y Textos Teóricos */}
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 mt-8">
                <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-2">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center">
                        <FileText className="w-4 h-4 mr-2 text-blue-600" /> Historial de Textos Teóricos Guardados
                    </h3>
                    {savedTexts.length > 0 && (
                        <button 
                            type="button"
                            aria-label="Borrar todo el historial de textos teóricos"
                            onClick={() => {
                                if (window.confirm("¿Seguro que deseas borrar todo el historial de apuntes teóricos?")) {
                                    storageService.clearTheoryHistory();
                                    setSavedTexts([]);
                                    setActiveTextId(null);
                                }
                            }}
                            className="text-[10px] text-red-500 hover:text-red-700 font-semibold border border-red-200 rounded px-2.5 py-1 hover:bg-red-50 transition"
                        >
                            Borrar Todo
                        </button>
                    )}
                </div>

                {savedTexts.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 py-6">No tienes apuntes teóricos guardados en el historial.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {savedTexts.map((item, idx) => (
                            <div 
                                key={item.id}
                                className={`p-4 rounded-xl border bg-white shadow-sm flex flex-col justify-between transition hover:border-blue-300 ${activeTextId === item.id ? 'border-blue-500 ring-2 ring-blue-50' : 'border-slate-200'}`}
                            >
                                <div className="mb-3">
                                    <div className="flex justify-between items-start gap-2">
                                        <h4 className="font-bold text-xs text-slate-700 truncate max-w-[70%]" title={item.title}>
                                            {item.title}
                                        </h4>
                                        <span className="text-[9px] text-slate-400 font-mono whitespace-nowrap">{item.timestamp}</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 line-clamp-2 mt-1.5 leading-relaxed">
                                        {savedTextPreviews[idx]}
                                    </p>
                                </div>
                                <div className="flex justify-end space-x-3 pt-2 border-t border-slate-100 text-[10px] font-bold">
                                    <button 
                                        type="button"
                                        aria-label={`Cargar "${item.title}" del historial`}
                                        onClick={() => {
                                            const cleanContent = sanitizeRichHtml(item.content || '');
                                            setText(cleanContent);
                                            setActiveTextId(item.id);
                                            setFeedback({
                                                message: `Cargado del historial: "${item.title}"`,
                                                type: 'status'
                                            });
                                        }}
                                        className="text-blue-600 hover:text-blue-800 transition"
                                    >
                                        Cargar
                                    </button>
                                    <span className="text-slate-200 select-none">|</span>
                                    <button 
                                        type="button"
                                        aria-label={`Eliminar "${item.title}" del historial`}
                                        onClick={() => {
                                            if (window.confirm(`¿Seguro que deseas eliminar "${item.title}" del historial?`)) {
                                                storageService.deleteTheoryNote(item.id);
                                                setSavedTexts(storageService.getTheoryHistory());
                                                if (activeTextId === item.id) setActiveTextId(null);
                                            }
                                        }}
                                        className="text-red-500 hover:text-red-700 transition"
                                    >
                                        Eliminar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PreparacionTeorica;
