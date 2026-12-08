import React, { useState, useEffect, useRef, useMemo, Suspense, lazy } from 'react';
import storageService from './services/storage/storageService';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import SimuladorReferenceText from './components/SimuladorReferenceText.jsx';
import TrainingCharStream from './components/TrainingCharStream.jsx';
import { getWordCursorState } from './utils/typingMetrics.js';
import { LEGAL_TEXTS } from './constants/legalTexts.js';
import { TRAINING_LESSONS, KEYBOARD_ROWS, getFingerForKey } from './constants/trainingLessons.js';
import { playTypingSound } from './services/audio/typingAudio.js';
import { createAmbientTyping } from './services/audio/ambientAudio.js';
import { evaluateTyping } from './services/evaluation/typingEvaluator.js';
import { 
    Play, RotateCcw, CheckCircle, Clock, User, Users, BookOpen, Settings,
    Star, Volume2, VolumeX, Award, ArrowLeft, History, Eye, Trash,
    Search, Coffee, Keyboard, Sun, Moon,
    Menu, X, Printer, Flame, Zap, Edit3, AlertTriangle, Plus, FilePlus
} from 'lucide-react';

const EvolutionCharts = lazy(() => import('./components/EvolutionCharts.jsx'));
const PreparacionTeorica = lazy(() => import('./components/PreparacionTeorica.jsx'));

const clampInt = (value, min, max, fallback) => {
    if (value === '' || value === null || value === undefined) return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
};

// ==========================================
// 3. COMPONENTES COMPARTIDOS
// ==========================================
const handleTabChange = (tab, setActiveTab) => {
    if (window.isTypingActive) {
        if (!window.confirm("Hay una prueba en curso. ¿Seguro que quieres salir y perder tu progreso?")) {
            return;
        }
    }
    setActiveTab(tab);
};

const Header = ({ activeTab, setActiveTab, theme, setTheme }) => {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    return (
        <header className="bg-white border-b border-gray-200 shadow-sm relative z-30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between h-16 items-center">
                    <div
                        role="button"
                        tabIndex={0}
                        aria-label="Ir a Simulador Judicial"
                        className="flex items-center space-x-3 cursor-pointer select-none"
                        onClick={() => handleTabChange('simulador', setActiveTab)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleTabChange('simulador', setActiveTab);
                            }
                        }}
                    >
                        <div className="bg-[#002B5C] text-white p-2 rounded flex flex-col items-center leading-none shadow-sm">
                            <span className="font-bold text-lg">SI</span>
                            <span className="font-bold text-lg">PJ</span>
                        </div>
                        <div>
                            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Plataforma de Ingreso</div>
                            <div className="text-xl font-black text-[#002B5C] leading-none">PODER JUDICIAL</div>
                        </div>
                    </div>
                    <div className="flex items-center space-x-3">
                        <nav className="hidden md:flex space-x-6" aria-label="Navegación principal">
                            <button 
                                type="button"
                                aria-current={activeTab === 'simulador' ? 'page' : undefined}
                                onClick={() => handleTabChange('simulador', setActiveTab)}
                                className={`font-semibold px-2 py-5 border-b-2 transition-colors cursor-pointer ${activeTab === 'simulador' ? 'text-[#002B5C] border-[#002B5C]' : 'text-gray-400 border-transparent hover:text-[#002B5C]'}`}>
                                Simulador Judicial
                            </button>
                            <button 
                                type="button"
                                aria-current={activeTab === 'entrenamiento' ? 'page' : undefined}
                                onClick={() => handleTabChange('entrenamiento', setActiveTab)}
                                className={`font-semibold px-2 py-5 border-b-2 transition-colors flex items-center cursor-pointer ${activeTab === 'entrenamiento' ? 'text-blue-600 border-blue-600' : 'text-gray-400 border-transparent hover:text-blue-600'}`}>
                                <Star className="w-4 h-4 mr-1" fill="currentColor"/> Entrenamiento de Dedos
                            </button>
                            <button 
                                type="button"
                                aria-current={activeTab === 'teoria' ? 'page' : undefined}
                                onClick={() => handleTabChange('teoria', setActiveTab)}
                                className={`font-semibold px-2 py-5 border-b-2 transition-colors flex items-center cursor-pointer ${activeTab === 'teoria' ? 'text-blue-600 border-blue-600' : 'text-gray-400 border-transparent hover:text-blue-600'}`}>
                                <Award className="w-4 h-4 mr-1"/> Preparación Teórica
                            </button>
                        </nav>
                        
                        <button 
                            type="button"
                            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                            className="p-2.5 rounded-full border border-gray-200 hover:bg-gray-100 hover:text-gray-900 transition-colors flex items-center justify-center text-gray-500 shadow-sm cursor-pointer"
                            title={theme === 'dark' ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
                            aria-label={theme === 'dark' ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
                        >
                            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>

                        {/* Botón menú móvil */}
                        <button 
                            type="button"
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            className="md:hidden p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
                            aria-expanded={mobileMenuOpen}
                        >
                            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Menú desplegable para móviles */}
            {mobileMenuOpen && (
                <div className="md:hidden bg-white border-b border-gray-200 px-4 pt-2 pb-4 space-y-2 shadow-lg">
                    <button 
                        type="button"
                        onClick={() => { handleTabChange('simulador', setActiveTab); setMobileMenuOpen(false); }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg font-semibold flex items-center justify-between cursor-pointer ${activeTab === 'simulador' ? 'bg-blue-50 text-[#002B5C] font-bold' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span>🏛️ Simulador Judicial</span>
                        {activeTab === 'simulador' && <span className="w-2 h-2 rounded-full bg-[#002B5C]"></span>}
                    </button>
                    <button 
                        type="button"
                        onClick={() => { handleTabChange('entrenamiento', setActiveTab); setMobileMenuOpen(false); }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg font-semibold flex items-center justify-between cursor-pointer ${activeTab === 'entrenamiento' ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center"><Star className="w-4 h-4 mr-2" fill="currentColor"/> Entrenamiento de Dedos</span>
                        {activeTab === 'entrenamiento' && <span className="w-2 h-2 rounded-full bg-blue-600"></span>}
                    </button>
                    <button 
                        type="button"
                        onClick={() => { handleTabChange('teoria', setActiveTab); setMobileMenuOpen(false); }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg font-semibold flex items-center justify-between cursor-pointer ${activeTab === 'teoria' ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center"><Award className="w-4 h-4 mr-2"/> Preparación Teórica</span>
                        {activeTab === 'teoria' && <span className="w-2 h-2 rounded-full bg-blue-600"></span>}
                    </button>
                </div>
            )}

            <div className="bg-[#001f40] text-white text-center py-2 text-sm font-medium tracking-wide">
                {activeTab === 'simulador' ? 'Simulador de Examen de Dactilografía' : activeTab === 'entrenamiento' ? 'Entrenamiento Interactivo de Dedos (Estilo TypingClub)' : 'Preparación Teórica - Generador de Audio de Estudio'}
            </div>
        </header>
    );
};

const UserBar = () => {
    const [userName, setUserName] = useState(() => {
        return storageService.getUserName();
    });
    const [isEditing, setIsEditing] = useState(false);
    const [tempName, setTempName] = useState(userName);

    const handleSaveName = () => {
        const cleaned = tempName.trim() || 'POSTULANTE_001';
        setUserName(cleaned);
        storageService.setUserName(cleaned);
        setIsEditing(false);
    };

    return (
        <div className="bg-[#e6f0fa] border border-[#b3d4f5] rounded-md p-3 flex flex-wrap justify-between items-center text-sm text-[#002B5C] mb-6 shadow-sm gap-2">
            <div className="flex items-center space-x-4 flex-wrap gap-y-2">
                {isEditing ? (
                    <div className="flex items-center space-x-2">
                        <User className="w-4 h-4 text-blue-700" />
                        <input 
                            type="text" 
                            aria-label="Nombre del postulante o juzgado"
                            className="px-2 py-1 border rounded bg-white text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleSaveName(); if (e.key === 'Escape') setIsEditing(false); }}
                            autoFocus
                        />
                        <button type="button" onClick={handleSaveName} className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 cursor-pointer">Guardar</button>
                    </div>
                ) : (
                    <button 
                        type="button"
                        onClick={() => { setTempName(userName); setIsEditing(true); }}
                        className="flex items-center font-semibold hover:text-blue-800 transition-colors group cursor-pointer"
                        title="Click para editar nombre o juzgado"
                        aria-label={`Editar nombre del postulante: ${userName}`}
                    >
                        <User className="w-4 h-4 mr-2 text-blue-700"/> 
                        <span>{userName}</span>
                        <Edit3 className="w-3.5 h-3.5 ml-1.5 opacity-60 group-hover:opacity-100 text-blue-600" />
                    </button>
                )}
                <span className="flex items-center font-bold text-blue-600"><CheckCircle className="w-4 h-4 mr-1"/> Acceso de Práctica Ilimitado</span>
            </div>
            <div className="flex items-center text-xs text-gray-500 font-medium">
                <Clock className="w-3.5 h-3.5 mr-1"/> {new Date().toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </div>
        </div>
    );
};

// ==========================================
// 4. MÓDULO: SIMULADOR (EXAMEN OFICIAL)
// ==========================================
const Simulador = () => {
    const [phase, setPhase] = useState('config');
    const [selectedTextId, setSelectedTextId] = useState(1);
    const [timeLimitMinutes, setTimeLimitMinutes] = useState(5);
    const [requiredWords, setRequiredWords] = useState(140);
    const [typedText, setTypedText] = useState('');
    const [timeRemaining, setTimeRemaining] = useState(0);
    const [isActive, setIsActive] = useState(false);
    const [results, setResults] = useState(null);
    const [strictMode, setStrictMode] = useState(false);
    const [strictWarning, setStrictWarning] = useState(false);
    const [showActaModal, setShowActaModal] = useState(false);
    const textareaRef = useRef(null);
    const strictWarningTimerRef = useRef(null);

    // Limpiar timer de aviso estricto al desmontar
    useEffect(() => {
        return () => {
            if (strictWarningTimerRef.current) {
                clearTimeout(strictWarningTimerRef.current);
            }
        };
    }, []);

    // Textos personalizados blindados con storageService
    const [rawCustomLegalTexts, _setCustomLegalTexts] = useState(() => {
        const initial = storageService.getCustomTexts();
        return Array.isArray(initial) ? initial : [];
    });
    const customLegalTexts = useMemo(() => Array.isArray(rawCustomLegalTexts) ? rawCustomLegalTexts : [], [rawCustomLegalTexts]);
    const setCustomLegalTexts = (val) => {
        _setCustomLegalTexts(prev => {
            const resolved = typeof val === 'function' ? val(prev) : val;
            return Array.isArray(resolved) ? resolved : (resolved ? [resolved] : []);
        });
    };
    const [isCreatingCustomText, setIsCreatingCustomText] = useState(false);
    const [newCustomTitle, setNewCustomTitle] = useState('');
    const [newCustomContent, setNewCustomContent] = useState('');

    const [rawSimHistory, _setSimHistory] = useState(() => {
        const initial = storageService.getSimHistory();
        return Array.isArray(initial) ? initial : [];
    });
    const simHistory = Array.isArray(rawSimHistory) ? rawSimHistory : [];
    const setSimHistory = (val) => {
        _setSimHistory(prev => {
            const resolved = typeof val === 'function' ? val(prev) : val;
            return Array.isArray(resolved) ? resolved : (resolved ? [resolved] : []);
        });
    };

    const allTexts = useMemo(() => {
        const safeCustom = Array.isArray(customLegalTexts) ? customLegalTexts : [];
        return [...LEGAL_TEXTS, ...safeCustom];
    }, [customLegalTexts]);

    const selectedTextObject = allTexts.find(t => t.id === selectedTextId) || LEGAL_TEXTS[0];

    const referenceWords = useMemo(() => {
        return selectedTextObject?.content ? selectedTextObject.content.trim().split(/\s+/) : [];
    }, [selectedTextObject]);

    const { currentWordIndex, enteredWordsCount: currentWordsEntered } = useMemo(
        () => getWordCursorState(typedText),
        [typedText]
    );

    const [candidateName, setCandidateName] = useState(() => storageService.getUserName());

    useEffect(() => {
        return storageService.onUserNameChange((newName) => {
            setCandidateName(newName || storageService.getUserName());
        });
    }, []);

    useEffect(() => {
        if (!showActaModal) return;
        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                setShowActaModal(false);
            }
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [showActaModal]);

    const handleFinish = () => {
        setIsActive(false);
        const safeMinutes = clampInt(timeLimitMinutes, 1, 60, 5);
        const safeRequired = clampInt(requiredWords, 1, 2000, 140);
        const timeSpentSec = safeMinutes * 60 - timeRemaining;
        const evalResult = evaluateTyping(selectedTextObject.content, typedText, timeSpentSec, safeRequired);
        const timeSpentMinutes = timeSpentSec / 60;

        const newResult = {
            ...evalResult,
            id: Date.now(),
            candidateName,
            timestamp: new Date().toLocaleString('es-AR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }),
            textId: selectedTextId,
            textTitle: selectedTextObject.title,
            timeLimitMinutes: safeMinutes,
            requiredWords: safeRequired,
            wpm: evalResult.wpm,
            errorsPerMinute: evalResult.errorsPerMinute,
            timeSpentMinutes,
            passed: evalResult.passed,
            strictMode
        };

        const updatedHistory = storageService.saveSimAttempt(newResult);
        setSimHistory(Array.isArray(updatedHistory) ? updatedHistory : (updatedHistory ? [updatedHistory] : []));
        setResults(newResult);
        setPhase('results');
    };

    useEffect(() => {
        window.isTypingActive = isActive;
        if (isActive && textareaRef.current) {
            textareaRef.current.focus();
        }
        return () => { window.isTypingActive = false; };
    }, [isActive]);

    const handleFinishRef = useRef(handleFinish);
    useEffect(() => {
        handleFinishRef.current = handleFinish;
    });

    useEffect(() => {
        let interval = null;
        let finishTimer = null;
        if (isActive && timeRemaining > 0) {
            interval = setInterval(() => setTimeRemaining(t => t - 1), 1000);
        } else if (isActive && timeRemaining === 0) {
            finishTimer = setTimeout(() => {
                handleFinishRef.current?.();
            }, 0);
        }
        return () => {
            if (interval) clearInterval(interval);
            if (finishTimer) clearTimeout(finishTimer);
        };
    }, [isActive, timeRemaining]);

    const handleStart = () => {
        const safeMinutes = clampInt(timeLimitMinutes, 1, 60, 5);
        const safeRequired = clampInt(requiredWords, 1, 2000, 140);
        setTimeLimitMinutes(safeMinutes);
        setRequiredWords(safeRequired);
        setTypedText(''); 
        setTimeRemaining(safeMinutes * 60); 
        setIsActive(true); 
        setPhase('typing');
    };

    const handleDeleteSelectedCustomText = () => {
        if (!selectedTextObject?.isCustom) return;
        if (!window.confirm(`¿Seguro que deseas eliminar el texto personalizado "${selectedTextObject.title}"?`)) {
            return;
        }
        const targetId = selectedTextObject.id;
        storageService.deleteCustomText(targetId);
        setCustomLegalTexts(prev => prev.filter(t => t.id !== targetId));
        setSelectedTextId(LEGAL_TEXTS[0].id);
    };

    const handleSaveCustomText = () => {
        if (!newCustomTitle.trim() || !newCustomContent.trim()) {
            alert('Por favor ingrese un título y el contenido del texto judicial.');
            return;
        }
        const newObj = {
            title: newCustomTitle.trim(),
            content: newCustomContent.trim(),
            isCustom: true
        };
        const updated = storageService.saveCustomText(newObj);
        setCustomLegalTexts(Array.isArray(updated) ? updated : (updated ? [updated] : []));
        const savedId = updated.id || (Array.isArray(updated) && updated[updated.length - 1]?.id);
        if (savedId) {
            setSelectedTextId(savedId);
        }
        setIsCreatingCustomText(false);
        setNewCustomTitle('');
        setNewCustomContent('');
    };

    const deleteSimAttempt = (id, e) => {
        e.stopPropagation();
        const safeHistory = Array.isArray(simHistory) ? simHistory : [];
        const updated = safeHistory.filter(x => x.id !== id);
        setSimHistory(updated);
        storageService.deleteSimAttempt(id);
    };

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    // Live WPM calculation during typing
    const safeLiveMinutes = clampInt(timeLimitMinutes, 1, 60, 5);
    const currentElapsedSec = Math.max(1, (safeLiveMinutes * 60) - timeRemaining);
    const currentLiveWPM = Math.round((currentWordsEntered / currentElapsedSec) * 60);

    return (
        <div className="w-full">
            {phase === 'config' && (
                <div className="space-y-8">
                    <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-200">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-bold text-[#002B5C] flex items-center">
                                <Settings className="w-6 h-6 mr-2" /> Configuración Examen Oficial
                            </h2>
                            <button
                                onClick={() => setIsCreatingCustomText(!isCreatingCustomText)}
                                className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs rounded-lg border border-blue-200 flex items-center transition-colors cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5 mr-1" />
                                {isCreatingCustomText ? 'Cerrar Carga' : 'Cargar Texto Propio'}
                            </button>
                        </div>

                        {isCreatingCustomText && (
                            <div className="mb-6 p-5 bg-blue-50/50 border border-blue-200 rounded-xl space-y-4">
                                <h3 className="font-bold text-sm text-[#002B5C] flex items-center">
                                    <FilePlus className="w-4 h-4 mr-1.5" /> Agregar Texto de Examen Personalizado (Fallo / Dictamen)
                                </h3>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Título del Texto:</label>
                                    <input 
                                        type="text" 
                                        className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#002B5C]"
                                        placeholder="Ej: Fallo 'Albarracin' - Corte Suprema"
                                        value={newCustomTitle}
                                        onChange={(e) => setNewCustomTitle(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Contenido Judicial a Copiar:</label>
                                    <textarea 
                                        className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm h-32 focus:ring-2 focus:ring-[#002B5C]"
                                        placeholder="Pegue aquí el texto oficial que desea practicar..."
                                        value={newCustomContent}
                                        onChange={(e) => setNewCustomContent(e.target.value)}
                                    />
                                </div>
                                <div className="flex justify-end space-x-2">
                                    <button 
                                        onClick={() => setIsCreatingCustomText(false)}
                                        className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
                                    >
                                        Cancelar
                                    </button>
                                    <button 
                                        onClick={handleSaveCustomText}
                                        className="px-4 py-2 bg-[#002B5C] hover:bg-blue-900 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                                    >
                                        Guardar y Usar
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="space-y-6">
                            <div>
                                <label htmlFor="sim-text-select" className="block text-sm font-semibold text-gray-700 mb-2">Texto a copiar:</label>
                                <div className="flex items-center gap-2">
                                    <select id="sim-text-select" className="w-full p-3 border border-gray-300 rounded focus:ring-2 focus:ring-[#002B5C]" value={selectedTextId} onChange={(e) => setSelectedTextId(Number(e.target.value))}>
                                        <optgroup label="Textos Oficiales Predefinidos">
                                            {LEGAL_TEXTS.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                                        </optgroup>
                                        {customLegalTexts.length > 0 && (
                                            <optgroup label="Mis Textos Personalizados">
                                                {customLegalTexts.map(t => <option key={t.id} value={t.id}>⭐ {t.title}</option>)}
                                            </optgroup>
                                        )}
                                    </select>
                                    {selectedTextObject?.isCustom && (
                                        <button
                                            type="button"
                                            onClick={handleDeleteSelectedCustomText}
                                            className="p-3 text-red-500 hover:text-red-700 hover:bg-red-50 border border-red-200 rounded transition-colors cursor-pointer shrink-0"
                                            title="Eliminar texto personalizado"
                                            aria-label={`Eliminar texto personalizado ${selectedTextObject.title}`}
                                        >
                                            <Trash className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label htmlFor="sim-minutes-input" className="block text-sm font-semibold text-gray-700 mb-2">Minutos:</label>
                                    <input
                                        id="sim-minutes-input"
                                        type="number"
                                        min="1"
                                        max="60"
                                        className="w-full p-3 border border-gray-300 rounded focus:ring-2 focus:ring-[#002B5C]"
                                        value={timeLimitMinutes}
                                        onChange={(e) => setTimeLimitMinutes(e.target.value)}
                                        onBlur={() => setTimeLimitMinutes(prev => clampInt(prev, 1, 60, 5))}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="sim-words-input" className="block text-sm font-semibold text-gray-700 mb-2">Palabras mínimas (Baremo oficial: 140):</label>
                                    <input
                                        id="sim-words-input"
                                        type="number"
                                        min="1"
                                        max="2000"
                                        className="w-full p-3 border border-gray-300 rounded focus:ring-2 focus:ring-[#002B5C]"
                                        value={requiredWords}
                                        onChange={(e) => setRequiredWords(e.target.value)}
                                        onBlur={() => setRequiredWords(prev => clampInt(prev, 1, 2000, 140))}
                                    />
                                </div>
                            </div>

                            {/* Modo Examen Estricto */}
                            <div className="p-4 bg-slate-50 border rounded-lg flex items-center justify-between">
                                <div className="flex items-center space-x-3">
                                    <AlertTriangle className={`w-5 h-5 ${strictMode ? 'text-amber-500' : 'text-gray-400'}`} />
                                    <div>
                                        <span className="font-bold text-sm text-gray-800 block">Modo Examen Estricto (Sin Backspace)</span>
                                        <span className="text-xs text-gray-500">Inhabilita la tecla de retroceso para simular condiciones oficiales de evaluación estricta.</span>
                                    </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input 
                                        type="checkbox" 
                                        checked={strictMode} 
                                        onChange={(e) => setStrictMode(e.target.checked)} 
                                        aria-label="Activar Modo Examen Estricto (Sin Backspace)"
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#002B5C]"></div>
                                </label>
                            </div>

                            <button type="button" onClick={handleStart} className="w-full bg-[#002B5C] hover:bg-blue-900 text-white font-bold py-4 px-6 rounded-lg text-lg flex justify-center items-center transition-colors shadow cursor-pointer">
                                <Play className="w-5 h-5 mr-2" /> Iniciar Simulador
                            </button>
                        </div>
                    </div>

                    {/* Historial de Intentos */}
                    <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-200">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-[#002B5C] flex items-center">
                                <History className="w-5 h-5 mr-2" /> Historial de Prácticas del Simulador
                            </h3>
                            {simHistory.length > 0 && (
                                <button 
                                    onClick={() => {
                                        if (window.confirm("¿Seguro que deseas borrar todo el historial del simulador?")) {
                                            setSimHistory([]);
                                            storageService.clearSimHistory();
                                        }
                                    }}
                                    className="text-xs text-red-500 hover:text-red-700 font-semibold border border-red-200 rounded px-2.5 py-1 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                    Borrar Todo
                                </button>
                            )}
                        </div>

                        {simHistory.length === 0 ? (
                            <p className="text-center text-gray-400 py-6 text-sm">Aún no tienes prácticas registradas en esta sección.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200 text-sm">
                                    <thead>
                                        <tr className="text-gray-400 font-semibold text-xs border-b">
                                            <th className="pb-3 text-left">Fecha y Hora</th>
                                            <th className="pb-3 text-left">Texto Seleccionado</th>
                                            <th className="pb-3 text-center">Velocidad</th>
                                            <th className="pb-3 text-center">Palabras (Escritas / Req.)</th>
                                            <th className="pb-3 text-center">Errores (G/L)</th>
                                            <th className="pb-3 text-center">Resultado</th>
                                            <th className="pb-3 text-center">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {simHistory.filter(Boolean).map((attempt) => (
                                            <tr key={attempt.id} className="text-gray-700 hover:bg-gray-50/50">
                                                <td className="py-3 font-medium text-gray-500 whitespace-nowrap">{attempt.timestamp}</td>
                                                <td className="py-3 font-semibold text-gray-800 max-w-[200px] truncate" title={attempt.textTitle}>
                                                    {attempt.textTitle}
                                                </td>
                                                <td className="py-3 text-center font-bold text-[#002B5C] whitespace-nowrap">
                                                    {attempt.wpm} PPM
                                                </td>
                                                <td className="py-3 text-center font-medium whitespace-nowrap">
                                                    {attempt.accountedWords} / {attempt.requiredWords}
                                                </td>
                                                <td className="py-3 text-center font-mono text-xs whitespace-nowrap">
                                                    <span className="text-red-600 font-semibold" title="Errores Graves">{attempt.majorErrors}G</span>
                                                    <span className="text-gray-400 mx-1">/</span>
                                                    <span className="text-amber-600 font-semibold" title="Errores Leves">{attempt.minorErrors}L</span>
                                                </td>
                                                <td className="py-3 text-center whitespace-nowrap">
                                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${attempt.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                        {attempt.passed ? 'APROBADO' : 'NO ALCANZADO'}
                                                    </span>
                                                </td>
                                                <td className="py-3 text-center whitespace-nowrap">
                                                    <div className="flex justify-center space-x-2">
                                                        <button 
                                                            type="button"
                                                            onClick={() => {
                                                                setResults(attempt);
                                                                setRequiredWords(attempt.requiredWords);
                                                                setPhase('results');
                                                            }}
                                                            className="p-1 text-blue-500 hover:text-blue-700 rounded hover:bg-blue-50 transition cursor-pointer"
                                                            title="Ver Detalle"
                                                            aria-label={`Ver detalle del intento ${attempt.timestamp}`}
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        <button 
                                                            type="button"
                                                            onClick={(e) => deleteSimAttempt(attempt.id, e)}
                                                            className="p-1 text-red-400 hover:text-red-600 rounded hover:bg-red-50 transition cursor-pointer"
                                                            title="Eliminar"
                                                            aria-label={`Eliminar intento ${attempt.timestamp}`}
                                                        >
                                                            <Trash className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {phase === 'typing' && (
                 <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <div className="flex flex-wrap justify-between items-center mb-4 bg-gray-50 p-4 rounded border gap-4">
                        <h3 className="font-bold text-[#002B5C] flex items-center">
                            <BookOpen className="w-5 h-5 mr-2"/> {selectedTextObject.title}
                        </h3>
                        <div className="flex items-center space-x-4">
                            {/* Velocímetro en tiempo real */}
                            <div className="flex items-center space-x-2 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-xs font-bold text-[#002B5C]">
                                <Zap className="w-4 h-4 text-amber-500" />
                                <span>Ritmo: {currentLiveWPM} PPM</span>
                            </div>
                            <div className="text-2xl font-mono font-bold bg-[#002B5C] text-white px-4 py-2 rounded tabular-nums">
                                {formatTime(timeRemaining)}
                            </div>
                        </div>
                    </div>

                    {strictWarning && (
                        <div role="alert" className="mb-3 p-2 bg-red-100 border border-red-300 text-red-700 text-xs font-bold rounded text-center">
                            ⚠️ Modo Examen Estricto: No está permitido borrar caracteres con retroceso.
                        </div>
                    )}

                    {/* Contenedor de Texto con Auto-Scroll Inteligente y Resaltado de Palabra Activa */}
                    <SimuladorReferenceText referenceWords={referenceWords} currentWordIndex={currentWordIndex} />

                    <textarea
                        ref={textareaRef}
                        aria-label="Área de escritura del examen"
                        className="w-full h-48 p-4 border-2 border-[#002B5C] rounded-lg focus:ring-4 focus:ring-blue-100 font-serif text-gray-800 text-base"
                        placeholder="Escriba aquí..."
                        value={typedText}
                        onChange={(e) => setTypedText(e.target.value)}
                        onKeyDown={(e) => {
                            if (strictMode && e.key === 'Backspace') {
                                e.preventDefault();
                                setStrictWarning(true);
                                if (strictWarningTimerRef.current) {
                                    clearTimeout(strictWarningTimerRef.current);
                                }
                                strictWarningTimerRef.current = setTimeout(() => {
                                    setStrictWarning(false);
                                    strictWarningTimerRef.current = null;
                                }, 1500);
                            }
                        }}
                        onPaste={(e) => e.preventDefault()}
                        spellCheck="false"
                    />
                    <div className="mt-4 flex justify-between items-center">
                        <span className="text-xs text-gray-500">
                            Palabras ingresadas: <strong className="text-gray-800">{currentWordsEntered}</strong>
                        </span>
                        <button onClick={handleFinish} className="px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold flex items-center transition-colors cursor-pointer shadow-sm">
                            <CheckCircle className="w-4 h-4 mr-2" /> Terminar Intento
                        </button>
                    </div>
                </div>
            )}

            {phase === 'results' && results && (
                <ErrorBoundary
                    key="sim-results-boundary"
                    resetKey={results?.id || phase}
                    fallbackTitle="Error al visualizar el resultado del examen"
                    fallbackMessage="Se produjo un problema al renderizar el informe de resultados. El intento ha sido guardado exitosamente en el historial."
                    onReset={() => setPhase('config')}
                >
                    <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-200 max-w-2xl mx-auto space-y-6">
                    <div className="text-center">
                        <h2 className={`text-4xl font-black tracking-wide ${results.passed ? 'text-green-600' : 'text-red-600'}`}>
                            {results.passed ? 'APROBADO' : 'NO ALCANZADO'}
                        </h2>
                        <p className="text-gray-500 mt-1">Resultado de la evaluación judicial de dactilografía</p>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                        <div className="bg-slate-50 p-4 rounded-lg border">
                            <span className="text-xs text-gray-500 uppercase block font-semibold">Palabras Computadas</span>
                            <span className="text-2xl font-bold text-slate-800 tabular-nums">{results.accountedWords}</span>
                            <span className="text-[10px] text-gray-400 block">Min. req: {results.requiredWords || requiredWords}</span>
                        </div>
                        <div className="bg-slate-50 p-4 rounded-lg border">
                            <span className="text-xs text-gray-500 uppercase block font-semibold">Velocidad</span>
                            <span className="text-2xl font-bold text-slate-800 tabular-nums">{results.wpm} PPM</span>
                        </div>
                        <div className="bg-slate-50 p-4 rounded-lg border">
                            <span className="text-xs text-gray-500 uppercase block font-semibold">Errores Graves</span>
                            <span className="text-2xl font-bold text-red-600 tabular-nums">{results.majorErrors}</span>
                        </div>
                        <div className="bg-slate-50 p-4 rounded-lg border">
                            <span className="text-xs text-gray-500 uppercase block font-semibold">Errores Leves</span>
                            <span className="text-2xl font-bold text-amber-500 tabular-nums">{results.minorErrors}</span>
                        </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-lg border text-sm text-slate-700 space-y-2">
                        <div className="flex justify-between border-b pb-2">
                            <span>Palabras en el texto original:</span>
                            <span className="font-bold">{results.totalWords}</span>
                        </div>
                        <div className="flex justify-between border-b pb-2">
                            <span>Palabras ingresadas:</span>
                            <span className="font-bold">{results.enteredWords}</span>
                        </div>
                        <div className="flex justify-between border-b pb-2">
                            <span>Palabras correctas:</span>
                            <span className="font-bold text-green-600">{results.correct}</span>
                        </div>
                        <div className="flex justify-between pb-1">
                            <span>Palabras omitidas / extras:</span>
                            <span className="font-bold text-red-500">{results.omitted}</span>
                        </div>
                    </div>

                    {/* Comparación de Palabras Tipeadas */}
                    <div className="bg-slate-50 p-6 rounded-xl border border-gray-200 max-h-60 overflow-y-auto">
                        <h4 className="text-gray-600 font-bold tracking-wider text-xs mb-4 uppercase text-center">
                            Revisión del Texto Evaluado (Palabra por Palabra)
                        </h4>
                        <div className="flex flex-wrap gap-2 text-justify font-serif text-lg leading-relaxed select-none">
                            {results.evaluatedOrig && Array.isArray(results.evaluatedOrig) && results.evaluatedOrig.filter(Boolean).map((wordObj, wIdx) => {
                                let wordClass = "";
                                let titleText = "";
                                const status = wordObj?.status;
                                if (status === 'correct') {
                                    wordClass = "text-green-600";
                                    titleText = "Correcta";
                                } else if (status === 'minor') {
                                    wordClass = "text-amber-600 bg-amber-50 border-b-2 border-amber-400 font-semibold px-0.5 rounded";
                                    titleText = "Error Leve (Acento o Mayúscula)";
                                } else if (status === 'major') {
                                    wordClass = "text-red-600 bg-red-50 border-b-2 border-red-500 font-bold px-0.5 rounded";
                                    titleText = "Error Grave (Falta de ortografía o palabra incorrecta)";
                                } else if (status === 'omitted') {
                                    wordClass = "text-gray-400 line-through opacity-60";
                                    titleText = "Palabra Omitida";
                                }
                                return (
                                    <span key={wIdx} className={`${wordClass} cursor-help`} title={titleText}>
                                        {wordObj?.text || ''}
                                    </span>
                                );
                            })}
                        </div>
                        <div className="mt-4 pt-3 border-t border-gray-200 flex justify-center space-x-6 text-[11px] font-medium text-gray-500">
                            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-green-500 mr-1.5"></span> Correcta</span>
                            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-amber-500 mr-1.5"></span> Error Leve</span>
                            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-red-500 mr-1.5"></span> Error Grave</span>
                            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-gray-400 mr-1.5"></span> Omitida</span>
                        </div>
                    </div>

                    <div className="flex flex-wrap justify-center gap-3">
                        <button 
                            onClick={() => setShowActaModal(true)} 
                            className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold transition-colors shadow flex items-center cursor-pointer"
                        >
                            <Printer className="w-4 h-4 mr-2" /> Generar Acta Oficial
                        </button>
                        <button 
                            onClick={() => setPhase('config')} 
                            className="px-6 py-3 bg-[#002B5C] hover:bg-blue-900 text-white rounded-lg font-bold transition-colors shadow cursor-pointer"
                        >
                            Volver al menú
                        </button>
                    </div>

                    {/* Modal Acta Oficial Imprimible */}
                    {showActaModal && (
                        <div
                            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="acta-modal-title"
                            onClick={(e) => {
                                if (e.target === e.currentTarget) {
                                    setShowActaModal(false);
                                }
                            }}
                        >
                            <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl space-y-6 text-slate-900 relative max-h-[90vh] overflow-y-auto">
                                <div className="text-center border-b pb-4">
                                    <div className="text-xs font-bold uppercase tracking-widest text-[#002B5C]">Poder Judicial de la Nación / Provincial</div>
                                    <h3 id="acta-modal-title" className="text-2xl font-black text-slate-900 mt-1">ACTA DE EVALUACIÓN DACTILOGRÁFICA</h3>
                                    <p className="text-xs text-gray-500 mt-0.5">Concurso de Ingreso al Escalafón Administrativo</p>
                                </div>

                                <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg border">
                                    <div><strong>Postulante:</strong> {results.candidateName || candidateName}</div>
                                    <div><strong>Fecha y Hora:</strong> {results.timestamp}</div>
                                    <div><strong>Texto Evaluado:</strong> {results.textTitle}</div>
                                    <div><strong>Duración:</strong> {results.timeLimitMinutes} minutos</div>
                                </div>

                                <div className="text-center py-4 border-y-2 border-dashed border-slate-300">
                                    <div className="text-xs font-bold text-gray-500 uppercase">Veredicto Oficial</div>
                                    <div className={`text-3xl font-black mt-1 ${results.passed ? 'text-green-600' : 'text-red-600'}`}>
                                        {results.passed ? 'APROBADO (Apto Dactilográfico)' : 'NO ALCANZADO (Insuficiente)'}
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1">
                                        Palabras netas computadas: <strong>{results.accountedWords}</strong> (Exigidas: {results.requiredWords})
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                                    <div className="p-3 bg-gray-50 rounded border">
                                        <span className="text-gray-500 block">Velocidad</span>
                                        <strong className="text-base text-slate-800">{results.wpm} PPM</strong>
                                    </div>
                                    <div className="p-3 bg-gray-50 rounded border">
                                        <span className="text-gray-500 block">Errores Graves</span>
                                        <strong className="text-base text-red-600">{results.majorErrors}</strong>
                                    </div>
                                    <div className="p-3 bg-gray-50 rounded border">
                                        <span className="text-gray-500 block">Errores Leves</span>
                                        <strong className="text-base text-amber-600">{results.minorErrors}</strong>
                                    </div>
                                </div>

                                <div className="flex justify-between items-center pt-4 border-t">
                                    <button 
                                        onClick={() => setShowActaModal(false)}
                                        className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
                                    >
                                        Cerrar
                                    </button>
                                    <button 
                                        onClick={() => window.print()}
                                        className="px-5 py-2.5 bg-[#002B5C] hover:bg-blue-900 text-white rounded-lg text-xs font-bold flex items-center shadow cursor-pointer"
                                    >
                                        <Printer className="w-4 h-4 mr-1.5" /> Imprimir / Exportar a PDF
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    </div>
                </ErrorBoundary>
            )}
        </div>
    );
};

// ==========================================
// 5. MÓDULO: ENTRENAMIENTO
// ==========================================

const KeyboardLayout = React.memo(({ expectedChar }) => {
    return (
        <div className="bg-gray-200 p-4 rounded-xl shadow-inner mt-6 max-w-3xl mx-auto border border-gray-300">
            {KEYBOARD_ROWS.map((row, rIdx) => (
                <div key={rIdx} className={`flex justify-center mb-1.5 space-x-1 ${rIdx === 1 ? 'ml-6' : rIdx === 2 ? 'ml-12' : ''}`}>
                    {row.map(key => {
                        const isExpected = expectedChar && key.toLowerCase() === expectedChar.toLowerCase();
                        let baseColor = 'bg-white text-gray-700';
                        const finger = getFingerForKey(key);
                        if (finger?.includes('Pinky')) baseColor = 'bg-blue-50 text-blue-800 border-blue-200';
                        if (finger?.includes('Ring')) baseColor = 'bg-green-50 text-green-800 border-green-200';
                        if (finger?.includes('Middle')) baseColor = 'bg-yellow-50 text-yellow-800 border-yellow-200';
                        if (finger?.includes('Index')) baseColor = 'bg-purple-50 text-purple-800 border-purple-200';

                        return (
                            <div key={key} className={`
                                relative w-11 h-11 flex items-center justify-center rounded-lg font-bold text-base uppercase
                                border-b-4 transition-colors duration-100 select-none
                                ${isExpected ? 'bg-blue-600 text-white border-blue-800 z-10 shadow-lg' : `${baseColor} border-gray-300`}
                            `}>
                                {key}
                                {(key === 'f' || key === 'j') && <div className="absolute bottom-1 w-3 h-0.5 bg-gray-400 rounded-full opacity-60"></div>}
                            </div>
                        );
                    })}
                </div>
            ))}
            {/* Barra espaciadora */}
            <div className="flex justify-center mt-2">
                <div className={`
                    w-64 h-11 rounded-lg border-b-4 flex items-center justify-center transition-colors duration-100
                    ${expectedChar === ' ' ? 'bg-blue-600 border-blue-800 shadow-lg' : 'bg-gray-100 border-gray-300'}
                `}></div>
            </div>
        </div>
    );
});

const HandsGuide = React.memo(({ expectedChar }) => {
    const targetFinger = getFingerForKey(expectedChar);
    
    const renderHand = (isLeft) => {
        const pfx = isLeft ? 'L-' : 'R-';
        const colors = {
            Pinky: targetFinger === `${pfx}Pinky` ? 'bg-blue-500 h-16' : 'bg-gray-300 h-12',
            Ring: targetFinger === `${pfx}Ring` ? 'bg-green-500 h-18' : 'bg-gray-300 h-14',
            Middle: targetFinger === `${pfx}Middle` ? 'bg-yellow-500 h-20' : 'bg-gray-300 h-16',
            Index: targetFinger === `${pfx}Index` ? 'bg-purple-500 h-18' : 'bg-gray-300 h-14',
            Thumb: targetFinger === 'Thumb' && isLeft ? 'bg-blue-500 h-12 rotate-45 mt-8' : (targetFinger === 'Thumb' && !isLeft ? 'bg-blue-500 h-12 -rotate-45 mt-8' : 'bg-gray-300 h-10 mt-8 ' + (isLeft?'rotate-45':'-rotate-45')),
        };

        return (
            <div className={`flex items-end space-x-1 ${isLeft ? 'flex-row' : 'flex-row-reverse'}`}>
                <div className={`w-5 rounded-t-full transition-all duration-300 ${colors.Pinky}`}></div>
                <div className={`w-5 rounded-t-full transition-all duration-300 ${colors.Ring}`}></div>
                <div className={`w-5 rounded-t-full transition-all duration-300 ${colors.Middle}`}></div>
                <div className={`w-5 rounded-t-full transition-all duration-300 ${colors.Index}`}></div>
                <div className={`w-5 rounded-t-full transition-all duration-300 origin-bottom ${colors.Thumb}`}></div>
            </div>
        );
    };

    return (
        <div className="flex justify-center space-x-32 mt-6 opacity-90">
            {renderHand(true)}
            {renderHand(false)}
        </div>
    );
});

// ==========================================
// COMPONENTE: GRÁFICOS DE EVOLUCIÓN (REDISEÑADO)
// Implementado de forma modular en ./components/EvolutionCharts.jsx
// ==========================================

// ==========================================
// COMPONENTE: PANTALLA DE RESULTADOS DETALLADOS
// ==========================================
const TrainingResultsUI = ({ 
    metrics, 
    onRetry, 
    onNext, 
    onBack, 
    lessonAttempts, 
    onPlayReplay,
    allAttempts,
    startIndex,
    setStartIndex,
    endIndex,
    setEndIndex,
    filteredAttempts
}) => {
    const bgDark = '#3e5c76'; 
    const circleYellow = '#f4b41a';

    const formatDur = (secs) => {
        if (!secs) return "0:00";
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const safeLessonAttempts = useMemo(() => {
        return (Array.isArray(lessonAttempts) ? lessonAttempts : []).filter(a => a && typeof a === 'object');
    }, [lessonAttempts]);

    const safeAllAttempts = useMemo(() => {
        return (Array.isArray(allAttempts) ? allAttempts : []).filter(a => a && typeof a === 'object');
    }, [allAttempts]);

    const minDuration = useMemo(() => {
        if (!safeLessonAttempts || safeLessonAttempts.length === 0) return null;
        return Math.min(...safeLessonAttempts.map(att => Number(att?.duration) || 999999));
    }, [safeLessonAttempts]);

    const maxSpeed = useMemo(() => {
        if (!safeLessonAttempts || safeLessonAttempts.length === 0) return null;
        return Math.max(...safeLessonAttempts.map(att => Number(att?.wpm) || 0));
    }, [safeLessonAttempts]);

    if (!metrics) {
        return (
            <div className="w-full bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                <div className="bg-white px-6 py-4 border-b flex justify-between items-center">
                    <button onClick={onBack} className="text-gray-600 hover:text-[#002B5C] font-semibold flex items-center transition-colors text-sm">
                        <ArrowLeft className="w-4 h-4 mr-2" /> Volver a las lecciones
                    </button>
                    <span className="text-sm font-bold text-gray-500 uppercase">Sin Intentos</span>
                </div>
                <div className="p-12 text-center flex flex-col items-center">
                    <div className="bg-blue-50 text-blue-600 p-4 rounded-full mb-4">
                        <Award className="w-12 h-12 opacity-40" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-800 mb-2">Aún no has practicado esta lección</h3>
                    <p className="text-gray-500 max-w-md mb-6 text-sm">Completa el ejercicio por primera vez para ver tus estadísticas detalladas, precisión de dedos y gráficos de evolución.</p>
                    <button onClick={onRetry} className="bg-blue-600 text-white px-8 py-3 rounded-full font-bold shadow hover:bg-blue-700 transition flex items-center">
                        <Play className="w-4 h-4 mr-2" /> INICIAR ENTRENAMIENTO
                    </button>
                </div>
            </div>
        );
    }

    const accuracy = Number(metrics?.precision) || 0;
    const currentWpm = Number(metrics?.wpm) || 0;
    const correctLetters = Number(metrics?.correctChars) || 0;
    const errorLetters = Number(metrics?.errorChars) || 0;
    const currentDuration = Number(metrics?.duration) || 0;

    let stars = 0;
    if (accuracy >= 98) stars = 5;
    else if (accuracy >= 95) stars = 4;
    else if (accuracy >= 90) stars = 3;
    else if (accuracy >= 80) stars = 2;
    else if (accuracy > 0) stars = 1;

    // Generar marcas de medidores (ticks) dinámicamente
    const precisionTicks = [];
    for (let i = 0; i < 40; i++) {
        const angle = (i * 360) / 40;
        const radians = (angle * Math.PI) / 180;
        const x1 = 70 + 50 * Math.cos(radians);
        const y1 = 70 + 50 * Math.sin(radians);
        const x2 = 70 + 44 * Math.cos(radians);
        const y2 = 70 + 44 * Math.sin(radians);
        precisionTicks.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />);
    }

    const speedTicks = [];
    for (let i = 0; i < 40; i++) {
        const angle = (i * 360) / 40;
        const radians = (angle * Math.PI) / 180;
        const x1 = 70 + 50 * Math.cos(radians);
        const y1 = 70 + 50 * Math.sin(radians);
        const x2 = 70 + 44 * Math.cos(radians);
        const y2 = 70 + 44 * Math.sin(radians);
        speedTicks.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />);
    }

    const durationTicks = [];
    for (let i = 0; i < 12; i++) {
        const angle = (i * 360) / 12;
        const radians = (angle * Math.PI) / 180;
        const x1 = 70 + 50 * Math.cos(radians);
        const y1 = 70 + 50 * Math.sin(radians);
        const x2 = 70 + 40 * Math.cos(radians);
        const y2 = 70 + 40 * Math.sin(radians);
        durationTicks.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />);
    }

    return (
        <div className="w-full bg-[#f3f4f6] rounded-xl overflow-hidden shadow-xl border border-gray-200">
            {/* Barra superior con botón de volver */}
            <div className="bg-white px-6 py-4 border-b flex justify-between items-center">
                <button onClick={onBack} className="text-gray-600 hover:text-[#002B5C] font-semibold flex items-center transition-colors text-sm">
                    <ArrowLeft className="w-4 h-4 mr-2" /> Volver a las lecciones
                </button>
                <span className="text-sm font-bold text-gray-500 uppercase">Estadísticas de Lección</span>
            </div>

            <div style={{ backgroundColor: bgDark }} className="py-10 px-6 flex flex-col items-center text-white relative">
                
                {/* Estrellas */}
                <div className="flex space-x-2 mb-8">
                    {[1,2,3,4,5].map(i => (
                        <Star key={i} className={`w-10 h-10 ${i <= stars ? 'text-yellow-400 fill-yellow-400 filter drop-shadow-[0_2px_6px_rgba(234,179,8,0.4)]' : 'text-slate-500 opacity-30'} transform ${i===3?'-translate-y-4':(i===2||i===4)?'-translate-y-2':''}`} />
                    ))}
                </div>

                {/* Recuadro de Estadísticas Detalladas */}
                <div className="bg-black/25 backdrop-blur-sm border border-white/10 rounded-xl py-3 px-8 mb-8 flex justify-center space-x-8 text-center text-sm w-full max-w-lg">
                    <div>
                        <span className="block text-gray-300 text-xs uppercase tracking-wider">Letras Escritas</span>
                        <strong className="text-xl font-bold text-white">{correctLetters + errorLetters}</strong>
                    </div>
                    <div className="w-px bg-white/10 my-1"></div>
                    <div>
                        <span className="block text-gray-300 text-xs uppercase tracking-wider">Letras Acertadas</span>
                        <strong className="text-xl font-bold text-green-400">{correctLetters}</strong>
                    </div>
                    <div className="w-px bg-white/10 my-1"></div>
                    <div>
                        <span className="block text-gray-300 text-xs uppercase tracking-wider">Letras Erradas</span>
                        <strong className="text-xl font-bold text-red-400">{errorLetters}</strong>
                    </div>
                </div>

                {/* Medidores */}
                <div className="flex flex-col md:flex-row justify-center items-center space-y-8 md:space-y-0 md:space-x-8 lg:space-x-12 w-full max-w-4xl px-4 mt-6">
                    {/* Medidor de Precisión */}
                    <div className="flex items-center">
                        <div className="hidden lg:flex flex-col items-end text-right mr-4 text-white/80 max-w-[120px]">
                            <span className="text-sm font-bold text-yellow-400">80%</span>
                            <span className="text-[10px] leading-tight uppercase font-medium">precisión mínima</span>
                            <div className="w-10 h-px bg-white/30 mt-1"></div>
                        </div>

                        <div className="relative w-36 h-36 flex flex-col items-center justify-center">
                            <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 140 140">
                                <circle cx="70" cy="70" r="50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                                <circle cx="70" cy="70" r="50" fill="none" stroke={circleYellow} strokeWidth="6" 
                                        strokeDasharray="314.16" strokeDashoffset={314.16 - (314.16 * Math.min(100, Math.max(0, accuracy))) / 100}
                                        strokeLinecap="round" />
                                {precisionTicks}
                            </svg>
                            <div className="z-10 text-center">
                                <div className="text-3xl font-black tabular-nums">{Math.round(accuracy)}%</div>
                                <div className="text-[9px] uppercase tracking-widest mt-0.5 text-white/70">precisión real</div>
                                <div className="text-[10px] font-semibold text-yellow-400/90 tabular-nums">{Math.round(accuracy)}%</div>
                            </div>
                            <div className="absolute -bottom-8 font-bold uppercase tracking-widest text-[11px] text-gray-300">precisión</div>
                        </div>
                    </div>

                    {/* Medidor de Duración */}
                    <div className="relative w-32 h-32 flex flex-col items-center justify-center">
                        <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 140 140">
                            {durationTicks}
                        </svg>
                        <div className="z-10 text-center">
                            <div className="text-2xl font-bold tabular-nums">{formatDur(currentDuration)}</div>
                            <div className="text-[8px] uppercase tracking-widest text-white/60">min:segundos</div>
                        </div>
                        <div className="absolute -bottom-10 font-bold uppercase tracking-widest text-[11px] text-gray-300">duración</div>
                    </div>

                    {/* Medidor de Velocidad */}
                    <div className="flex items-center">
                        <div className="relative w-36 h-36 flex flex-col items-center justify-center">
                            <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 140 140">
                                <circle cx="70" cy="70" r="50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                                <circle cx="70" cy="70" r="50" fill="none" stroke={circleYellow} strokeWidth="6" 
                                        strokeDasharray="314.16" strokeDashoffset={314.16 - (314.16 * Math.min(100, (currentWpm / 60) * 100)) / 100}
                                        strokeLinecap="round" />
                                {speedTicks}
                            </svg>
                            <div className="z-10 text-center">
                                <div className="text-3xl font-black tabular-nums">{Math.round(currentWpm)}</div>
                                <div className="text-[9px] uppercase tracking-widest mt-0.5 text-white/70">ppm</div>
                            </div>
                            <div className="absolute -bottom-8 font-bold uppercase tracking-widest text-[11px] text-gray-300">velocidad</div>
                        </div>

                        <div className="hidden lg:flex flex-col items-start text-left ml-4 text-white/80 max-w-[120px]">
                            <span className="text-sm font-bold text-yellow-400">10 ppm</span>
                            <span className="text-[10px] leading-tight uppercase font-medium">Requisito: 3 ppm</span>
                            <div className="w-10 h-px bg-white/30 mt-1"></div>
                        </div>
                    </div>
                </div>

                {/* Puntuación */}
                <div className="mt-14 text-center">
                    <div className="text-5xl font-black tracking-tight tabular-nums">
                        {Math.round((currentWpm * (accuracy / 100) * 100)) || 0}
                    </div>
                    <div className="h-0.5 w-48 bg-white/20 mx-auto my-1.5"></div>
                    <div className="text-xs font-bold tracking-widest uppercase text-yellow-400">PUNTUACIÓN OBTENIDA</div>
                </div>
            </div>

            {/* Sección Inferior Clara */}
            <div className="bg-gray-50 p-8">
                <div className="text-center text-gray-400 font-bold tracking-widest text-xs mb-6 uppercase">
                    Reproducción de la práctica actual
                </div>
                
                <div className="bg-white rounded-xl p-6 shadow-inner border border-gray-200 mb-8 font-mono text-2xl leading-loose text-center whitespace-pre-wrap break-all">
                     {(metrics?.text || '').split('').map((char, idx) => {
                        const hasError = metrics?.errorIndices && metrics.errorIndices[idx];
                        const charToShow = char === ' ' ? '␣' : char;
                        const charClass = hasError 
                            ? "bg-red-100 text-red-700 border-b-2 border-red-500 font-semibold" 
                            : "bg-green-50 text-green-700";
                        return (
                            <span key={idx} className={`${charClass} px-0.5 mx-[1px] rounded inline-block`}>
                                {charToShow}
                            </span>
                        );
                     })}
                </div>


                <div className="flex justify-center space-x-4 mb-8">
                    <button onClick={onRetry} className="bg-white text-gray-700 px-8 py-3 rounded-full font-bold shadow-sm hover:shadow transition flex items-center border border-gray-300">
                        <RotateCcw className="w-4 h-4 mr-2" /> REPETIR INTENTO
                    </button>
                    <button onClick={onNext} className="bg-blue-600 text-white px-8 py-3 rounded-full font-bold shadow hover:bg-blue-700 transition flex items-center">
                        SIGUIENTE LECCIÓN <Play className="w-4 h-4 ml-2" />
                    </button>
                </div>

                {/* Filtro de Línea de Tiempo de Intentos (Visualización e interactividad premium) */}
                {safeAllAttempts && safeAllAttempts.length > 0 && (
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm w-full flex flex-col mt-8">
                        <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 mb-4 flex items-center">
                            <Clock className="w-4 h-4 mr-2 text-blue-600" /> Línea de Tiempo de Intentos
                        </h4>
                        
                        {/* Visual timeline track */}
                        <div className="relative flex items-center justify-between w-full px-6 py-8 bg-slate-50 border border-slate-100 rounded-xl mb-4 select-none">
                            {/* The track line */}
                            <div className="absolute left-6 right-6 h-1.5 bg-slate-200 top-1/2 -translate-y-1/2 rounded-full"></div>
                            
                            {/* Active range line */}
                            <div 
                                className="absolute h-1.5 bg-blue-500 top-1/2 -translate-y-1/2 rounded-full transition-all duration-300"
                                style={{
                                    left: `${6 + (startIndex / (safeAllAttempts.length - 1 || 1)) * 88}%`,
                                    right: `${6 + ((safeAllAttempts.length - 1 - endIndex) / (safeAllAttempts.length - 1 || 1)) * 88}%`
                                }}
                            ></div>
                            
                            {safeAllAttempts.map((att, idx) => {
                                const isActive = idx >= startIndex && idx <= endIndex;
                                const pct = (idx / (safeAllAttempts.length - 1 || 1)) * 100;
                                const attWpm = Number(att?.wpm) || 0;
                                const attPrec = Number(att?.precision) || 0;
                                
                                return (
                                    <div 
                                        key={att?.id || idx}
                                        style={{ left: `calc(6% + ${pct * 0.88}%)` }}
                                        className="absolute -translate-x-1/2 top-1/2 -translate-y-1/2 group cursor-pointer z-20"
                                        onClick={() => {
                                            if (idx < startIndex) {
                                                setStartIndex(idx);
                                            } else if (idx > endIndex) {
                                                setEndIndex(idx);
                                            } else {
                                                if (idx - startIndex < endIndex - idx) {
                                                    setStartIndex(idx);
                                                } else {
                                                    setEndIndex(idx);
                                                }
                                            }
                                        }}
                                    >
                                        {/* Dot indicator */}
                                        <div 
                                            className={`w-5 h-5 rounded-full border-2 transition-all duration-300 shadow-sm flex items-center justify-center ${
                                                isActive 
                                                    ? 'bg-blue-600 border-white scale-125 ring-4 ring-blue-50' 
                                                    : 'bg-white border-slate-300 hover:border-slate-500'
                                            }`}
                                        >
                                            <span className={`text-[8px] font-bold ${isActive ? 'text-white' : 'text-slate-400'}`}>
                                                {idx + 1}
                                            </span>
                                        </div>
                                        
                                        {/* Tooltip */}
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 bg-slate-900 text-white text-[10px] py-2 px-3 rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-200 shadow-lg whitespace-nowrap z-30 flex flex-col items-center">
                                            <span className="font-semibold text-yellow-400">{att?.timestamp || ''}</span>
                                            <span className="mt-1 text-gray-200">{attWpm} PPM | {attPrec}% Precisión</span>
                                            <span className="text-[8px] text-gray-400 mt-1 font-normal">Clic para ajustar el filtro</span>
                                            <div className="w-2 h-2 bg-slate-900 rotate-45 absolute top-full -translate-y-1 left-1/2 -translate-x-1/2"></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        
                        {/* Controls for fine-tuning range */}
                        <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-gray-600">
                            <div className="flex items-center space-x-2">
                                <span>Desde:</span>
                                <select 
                                    value={startIndex} 
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setStartIndex(val);
                                        if (val > endIndex) setEndIndex(val);
                                    }}
                                    className="border border-slate-200 rounded p-1.5 bg-white text-gray-700 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-sm cursor-pointer"
                                >
                                    {safeAllAttempts.map((att, idx) => (
                                        <option key={idx} value={idx}>{idx + 1} - {att?.timestamp || ''} ({Number(att?.wpm) || 0} PPM)</option>
                                    ))}
                                </select>
                            </div>
                            
                            <div className="text-slate-500 font-bold text-center bg-slate-50 px-3 py-1 rounded-full border border-slate-100 shadow-inner">
                                Visualizando {filteredAttempts?.length || 0} de {safeAllAttempts.length} intentos de esta práctica
                            </div>
                            
                            <div className="flex items-center space-x-2">
                                <span>Hasta:</span>
                                <select 
                                    value={endIndex} 
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setEndIndex(val);
                                        if (val < startIndex) setStartIndex(val);
                                    }}
                                    className="border border-slate-200 rounded p-1.5 bg-white text-gray-700 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-sm cursor-pointer"
                                >
                                    {safeAllAttempts.map((att, idx) => (
                                        <option key={idx} value={idx} disabled={idx < startIndex}>{idx + 1} - {att?.timestamp || ''} ({Number(att?.wpm) || 0} PPM)</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                )}

                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 mt-8">
                    <h4 className="text-gray-600 font-bold tracking-wider text-xs mb-4 uppercase text-center">
                        Tus intentos anteriores en esta lección:
                    </h4>
                    
                    {safeLessonAttempts.length === 0 ? (
                        <p className="text-center text-gray-400 text-sm py-4">No hay registros previos para esta lección.</p>
                    ) : (
                        <div className="overflow-x-auto overflow-y-auto max-h-[720px] pr-2">
                            <table className="min-w-full divide-y divide-gray-200 text-sm">
                                <thead className="sticky top-0 bg-white dark:bg-[#1e1e2e] z-10 shadow-sm">
                                    <tr className="text-gray-400 font-bold text-xs uppercase tracking-wider">
                                        <th className="py-3 px-4 text-left bg-white dark:bg-[#1e1e2e]">Cuando</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Estrellas</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Puntuación</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Velocidad</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Precisión</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Escritas</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Acertadas</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Erradas</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Duración</th>
                                        <th className="py-3 px-4 text-center bg-white dark:bg-[#1e1e2e]">Ver</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {safeLessonAttempts.map((att, index) => {
                                        const attCorrect = Number(att?.correctChars) || 0;
                                        const attErrors = Number(att?.errorChars) || 0;
                                        const totalWritten = attCorrect + attErrors;
                                        const attWpm = Number(att?.wpm) || 0;
                                        const attPrec = Number(att?.precision) || 0;
                                        const attDuration = Number(att?.duration) || 0;
                                        const attStars = Number(att?.stars) || 0;

                                        return (
                                            <tr key={att?.id || index} className="text-gray-700 hover:bg-gray-50/50">
                                                <td className="py-3 px-4 text-left font-medium text-gray-500">{att?.timestamp || ''}</td>
                                                <td className="py-3 px-4 text-center">
                                                    <div className="flex justify-center text-yellow-400">
                                                        {[1,2,3,4,5].map(starNum => (
                                                            <Star key={starNum} className={`w-4 h-4 ${starNum <= attStars ? 'fill-yellow-400' : 'text-gray-200'}`} />
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4 text-center font-bold text-gray-800 tabular-nums">
                                                    {Math.round(attWpm * (attPrec / 100) * 100) || 0}
                                                </td>
                                                <td className="py-3 px-4 text-center font-semibold text-gray-900 tabular-nums">
                                                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                                        attWpm === maxSpeed 
                                                            ? 'bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800/30' 
                                                            : ''
                                                    }`}>
                                                        {Math.round(attWpm)} ppm
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-center font-medium text-green-600 tabular-nums">{Math.round(attPrec)}%</td>
                                                <td className="py-3 px-4 text-center font-semibold text-slate-700 tabular-nums">{totalWritten}</td>
                                                <td className="py-3 px-4 text-center font-semibold text-green-600 tabular-nums">{attCorrect}</td>
                                                <td className="py-3 px-4 text-center font-semibold text-red-500 tabular-nums">{attErrors}</td>
                                                <td className="py-3 px-4 text-center font-mono text-gray-600 tabular-nums">
                                                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                                        attDuration === minDuration 
                                                            ? 'bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800/30' 
                                                            : ''
                                                    }`}>
                                                        {formatDur(attDuration)}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-center">
                                                    <button onClick={() => onPlayReplay(att)} className="text-blue-500 hover:text-blue-700">
                                                        <Play className="w-4 h-4 mx-auto" />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const HandsKeyboardIntro = ({ step, lessonId }) => {
    // Keyboard row arrays
    const row1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
    const row2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'];
    const row3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'];

    // Coordinates mapping
    const getKeyCoords = (char) => {
        const c = char.toLowerCase();
        let idx = row1.indexOf(c);
        if (idx !== -1) return { x: 100 + idx * 56, y: 50 };
        idx = row2.indexOf(c);
        if (idx !== -1) return { x: 120 + idx * 56, y: 106 };
        idx = row3.indexOf(c);
        if (idx !== -1) return { x: 140 + idx * 56, y: 162 };
        if (c === ' ') return { x: 260, y: 218, w: 240, h: 48 };
        return null;
    };

    const renderKey = (char) => {
        const coords = getKeyCoords(char);
        if (!coords) return null;

        const isF = char === 'f';
        const isJ = char === 'j';
        const isD = char === 'd';
        const isK = char === 'k';
        const isS = char === 's';
        const isL = char === 'l';
        const isA = char === 'a';
        const isNee = char === 'ñ';
        const isG = char === 'g';
        const isH = char === 'h';
        const isR = char === 'r';
        const isU = char === 'u';
        const isE = char === 'e';
        const isI = char === 'i';
        const isW = char === 'w';
        const isO = char === 'o';
        const isQ = char === 'q';
        const isY = char === 'y';
        const isT = char === 't';
        const isP = char === 'p';
        const isV = char === 'v';
        const isM = char === 'm';
        
        let isHighlighted = false;
        if (lessonId === 5) {
            if (step === 1 && isD) isHighlighted = true;
            if (step === 2 && isK) isHighlighted = true;
            if (step === 3 && (isD || isK)) isHighlighted = true;
        } else if (lessonId === 9) {
            if (step === 1 && isS) isHighlighted = true;
            if (step === 2 && isL) isHighlighted = true;
            if (step === 3 && (isS || isL)) isHighlighted = true;
        } else if (lessonId === 12) {
            if (step === 1 && isA) isHighlighted = true;
            if (step === 2 && isNee) isHighlighted = true;
            if (step === 3 && (isA || isNee)) isHighlighted = true;
        } else if (lessonId === 18) {
            if (step === 1 && isG) isHighlighted = true;
            if (step === 2 && isH) isHighlighted = true;
            if (step === 3 && (isG || isH)) isHighlighted = true;
        } else if (lessonId === 23) {
            if (step === 1 && isR) isHighlighted = true;
            if (step === 2 && isU) isHighlighted = true;
            if (step === 3 && (isR || isU)) isHighlighted = true;
        } else if (lessonId === 26) {
            if (step === 1 && isE) isHighlighted = true;
            if (step === 2 && isI) isHighlighted = true;
            if (step === 3 && (isE || isI)) isHighlighted = true;
        } else if (lessonId === 34) {
            if (step === 1 && isW) isHighlighted = true;
            if (step === 2 && isO) isHighlighted = true;
            if (step === 3 && (isW || isO)) isHighlighted = true;
        } else if (lessonId === 38) {
            if (step === 1 && isQ) isHighlighted = true;
            if (step === 2 && isY) isHighlighted = true;
            if (step === 3 && (isQ || isY)) isHighlighted = true;
        } else if (lessonId === 41) {
            if (step === 1 && isT) isHighlighted = true;
            if (step === 2 && isP) isHighlighted = true;
            if (step === 3 && (isT || isP)) isHighlighted = true;
        } else if (lessonId === 51) {
            if (step === 1 && isV) isHighlighted = true;
            if (step === 2 && isM) isHighlighted = true;
            if (step === 3 && (isV || isM)) isHighlighted = true;
        } else {
            if (step === 1 && isF) isHighlighted = true;
            if (step === 2 && isJ) isHighlighted = true;
            if (step === 3 && (isF || isJ)) isHighlighted = true;
        }

        return (
            <g key={char}>
                {isHighlighted && (
                    <circle 
                        cx={coords.x + 24} 
                        cy={coords.y + 24} 
                        r={44} 
                        fill="rgba(37, 99, 225, 0.12)" 
                        className="motion-safe:animate-pulse"
                    />
                )}
                {isHighlighted && (
                    <circle 
                        cx={coords.x + 24} 
                        cy={coords.y + 24} 
                        r={28} 
                        fill="rgba(37, 99, 225, 0.22)" 
                        className="motion-safe:animate-pulse"
                    />
                )}
                <rect 
                    x={coords.x} 
                    y={coords.y} 
                    width={48} 
                    height={48} 
                    rx={8} 
                    className={`transition-colors duration-300 ${
                        isHighlighted 
                            ? 'fill-blue-600 stroke-blue-800 stroke-2' 
                            : 'fill-white stroke-slate-300'
                    }`}
                    style={{ filter: isHighlighted ? 'drop-shadow(0 4px 6px rgba(37,99,235,0.3))' : '' }}
                />
                <text 
                    x={coords.x + 24} 
                    y={coords.y + 29} 
                    textAnchor="middle" 
                    className={`font-sans font-bold text-base select-none uppercase ${
                        isHighlighted ? 'fill-white' : 'fill-slate-600'
                    }`}
                >
                    {char}
                </text>
                {/* Bump on f & j keys */}
                {(isF || isJ) && (
                    <line 
                        x1={coords.x + 18} 
                        y1={coords.y + 38} 
                        x2={coords.x + 30} 
                        y2={coords.y + 38} 
                        stroke={isHighlighted ? '#bfdbfe' : '#94a3b8'} 
                        strokeWidth={2} 
                        strokeLinecap="round"
                    />
                )}
            </g>
        );
    };

    const isSpaceHighlighted = step === 3;

    return (
        <svg viewBox="0 0 800 480" className="w-full h-auto">
            {/* Keyboard Background Panel */}
            <rect x={70} y={30} width={660} height={252} rx={16} fill="#f1f5f9" stroke="#e2e8f0" strokeWidth={2} />

            {/* Row 1 Keys */}
            {row1.map(renderKey)}

            {/* Row 2 Keys */}
            {row2.map(renderKey)}

            {/* Row 3 Keys */}
            {row3.map(renderKey)}

            {/* Space Bar Key */}
            <g>
                {isSpaceHighlighted && (
                    <rect 
                        x={260 - 8} 
                        y={218 - 8} 
                        width={240 + 16} 
                        height={48 + 16} 
                        rx={12} 
                        fill="rgba(37, 99, 225, 0.12)" 
                        className="motion-safe:animate-pulse"
                    />
                )}
                <rect 
                    x={260} 
                    y={218} 
                    width={240} 
                    height={48} 
                    rx={8} 
                    className={`transition-colors duration-300 ${
                        isSpaceHighlighted 
                            ? 'fill-blue-600 stroke-blue-800 stroke-2' 
                            : 'fill-white stroke-slate-300'
                    }`}
                    style={{ filter: isSpaceHighlighted ? 'drop-shadow(0 4px 6px rgba(37,99,235,0.3))' : '' }}
                />
                {isSpaceHighlighted && (
                    <text 
                        x={380} 
                        y={247} 
                        textAnchor="middle" 
                        className="font-sans font-bold text-xs select-none fill-white uppercase tracking-wider"
                    >
                        espacio
                    </text>
                )}
            </g>

            {/* Hands Outlines (drawn on top of keys) */}
            
            {/* Left Hand Outline */}
            <path 
                d="M100,480 C110,400 120,330 135,310 C130,270 135,225 142,210 C146,200 152,200 154,210 C160,240 165,280 170,300 C175,260 185,210 195,195 C200,185 208,185 210,195 C215,230 220,275 225,295 C230,250 240,200 252,190 C258,180 266,180 268,190 C273,230 276,270 278,290 C285,240 295,200 308,195 C314,188 322,188 324,195 C328,225 320,270 310,310 C320,310 330,290 342,275 C348,268 355,272 355,280 C350,300 330,340 300,380 C270,410 260,450 250,480"
                fill="none" 
                stroke="#cbd5e1" 
                strokeWidth={2} 
                strokeLinejoin="round"
                className="opacity-70"
            />
            
            {/* Right Hand Outline */}
            <path 
                d="M700,480 C690,400 680,330 665,310 C670,270 665,225 658,210 C654,200 648,200 646,210 C640,240 635,280 630,300 C625,260 615,210 605,195 C600,185 592,185 590,195 C585,230 580,275 575,295 C570,250 560,200 548,190 C542,180 534,180 532,190 C527,230 524,270 522,290 C515,240 505,200 492,195 C486,188 478,188 476,195 C472,225 480,270 490,310 C480,310 470,290 458,275 C452,268 445,272 445,280 C450,300 470,340 500,380 C530,410 540,450 550,480"
                fill="none" 
                stroke="#cbd5e1" 
                strokeWidth={2} 
                strokeLinejoin="round"
                className="opacity-70"
            />

            {/* Interactive Highlights */}
            
            {/* Left Hand Highlight */}
            {lessonId === 5 || lessonId === 26 ? (
                // Left Middle Finger Highlight in Step 1 or 3
                (step === 1 || step === 3) && (
                    <path 
                        d="M225,295 C230,250 240,200 252,190 C258,180 266,180 268,190 C273,230 276,270 278,290" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (lessonId === 9 || lessonId === 34) ? (
                // Left Ring Finger Highlight in Step 1 or 3
                (step === 1 || step === 3) && (
                    <path 
                        d="M170,300 C175,260 185,210 195,195 C200,185 208,185 210,195 C215,230 220,275 225,295" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (lessonId === 12 || lessonId === 38) ? (
                // Left Pinky Highlight in Step 1 or 3
                (step === 1 || step === 3) && (
                    <path 
                        d="M135,310 C130,270 135,225 142,210 C146,200 152,200 154,210 C160,240 165,280 170,300" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (
                // Left Index Finger Highlight in Step 1 or 3
                (step === 1 || step === 3) && (
                    <path 
                        d="M278,290 C285,240 295,200 308,195 C314,188 322,188 324,195 C328,225 320,270 310,310" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            )}

            {/* Right Hand Highlight */}
            {lessonId === 5 || lessonId === 26 ? (
                // Right Middle Finger Highlight in Step 2 or 3
                (step === 2 || step === 3) && (
                    <path 
                        d="M575,295 C570,250 560,200 548,190 C542,180 534,180 532,190 C527,230 524,270 522,290" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (lessonId === 9 || lessonId === 34) ? (
                // Right Ring Finger Highlight in Step 2 or 3
                (step === 2 || step === 3) && (
                    <path 
                        d="M630,300 C625,260 615,210 605,195 C600,185 592,185 590,195 C585,230 580,275 575,295" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (lessonId === 12 || lessonId === 41) ? (
                // Right Pinky Highlight in Step 2 or 3
                (step === 2 || step === 3) && (
                    <path 
                        d="M665,310 C670,270 665,225 658,210 C654,200 648,200 646,210 C640,240 635,280 630,300" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            ) : (
                // Right Index Finger Highlight in Step 2 or 3
                (step === 2 || step === 3) && (
                    <path 
                        d="M522,290 C515,240 505,200 492,195 C486,188 478,188 476,195 C472,225 480,270 490,310" 
                        fill="none" 
                        stroke="#2563eb" 
                        strokeWidth={4.5} 
                        strokeLinecap="round"
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                    />
                )
            )}
        </svg>
    );
};

const HandsKeyboardInteractive = React.memo(({ expectedChar, anchorKey }) => {
    const row1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
    const row2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'];
    const row3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'];

    const getKeyCoords = (char) => {
        const c = char.toLowerCase();
        let idx = row1.indexOf(c);
        if (idx !== -1) return { x: 100 + idx * 56, y: 50 };
        idx = row2.indexOf(c);
        if (idx !== -1) return { x: 120 + idx * 56, y: 106 };
        idx = row3.indexOf(c);
        if (idx !== -1) return { x: 140 + idx * 56, y: 162 };
        if (c === ' ') return { x: 260, y: 218, w: 240, h: 48 };
        return null;
    };

    const renderFingerHighlight = (expectedFinger, anchorFinger, fingerName, pathD, isThumbLeft = null) => {
        const isExpected = (fingerName === 'Thumb' && isThumbLeft !== null)
            ? ((expectedFinger === 'Thumb') && (isThumbLeft ? (anchorKey === 'j') : (anchorKey === 'f')))
            : (expectedFinger === fingerName);

        const isAnchor = (fingerName === 'Thumb' && isThumbLeft !== null) 
            ? false 
            : (anchorFinger === fingerName);

        if (isExpected) {
            return (
                <path 
                    d={pathD} 
                    fill="none" 
                    stroke="#2563eb" 
                    strokeWidth={4.5} 
                    strokeLinecap="round"
                    style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.4))' }}
                />
            );
        }
        if (isAnchor) {
            return (
                <path 
                    d={pathD} 
                    fill="none" 
                    stroke="#ea580c" 
                    strokeWidth={4.5} 
                    strokeLinecap="round"
                    style={{ filter: 'drop-shadow(0 2px 4px rgba(234,88,12,0.4))' }}
                />
            );
        }
        return null;
    };

    const renderKey = (char) => {
        const coords = getKeyCoords(char);
        if (!coords) return null;

        const isExpected = expectedChar && char.toLowerCase() === expectedChar.toLowerCase();
        const isAnchor = anchorKey && char.toLowerCase() === anchorKey.toLowerCase();
        
        let highlightClass = 'fill-white stroke-slate-300';
        let textClass = 'fill-slate-600';
        let filterEffect = '';
        let isHighlighted = false;

        if (isAnchor) {
            highlightClass = 'fill-orange-500 stroke-orange-600 stroke-2';
            textClass = 'fill-white';
            filterEffect = 'drop-shadow(0 4px 6px rgba(249,115,22,0.3))';
            isHighlighted = true;
        } else if (isExpected) {
            highlightClass = 'fill-blue-600 stroke-blue-800 stroke-2';
            textClass = 'fill-white';
            filterEffect = 'drop-shadow(0 4px 6px rgba(37,99,235,0.3))';
            isHighlighted = true;
        }

        const isF = char === 'f';
        const isJ = char === 'j';

        return (
            <g key={char}>
                {isExpected && (
                    <>
                        <circle 
                            cx={coords.x + 24} 
                            cy={coords.y + 24} 
                            r={44} 
                            fill="rgba(37, 99, 225, 0.12)" 
                            className="motion-safe:animate-pulse"
                        />
                        <circle 
                            cx={coords.x + 24} 
                            cy={coords.y + 24} 
                            r={28} 
                            fill="rgba(37, 99, 225, 0.22)" 
                            className="motion-safe:animate-pulse"
                        />
                    </>
                )}
                {isAnchor && (
                    <>
                        <circle 
                            cx={coords.x + 24} 
                            cy={coords.y + 24} 
                            r={44} 
                            fill="rgba(249, 115, 22, 0.12)" 
                            className="motion-safe:animate-pulse"
                        />
                        <circle 
                            cx={coords.x + 24} 
                            cy={coords.y + 24} 
                            r={28} 
                            fill="rgba(249, 115, 22, 0.22)" 
                            className="motion-safe:animate-pulse"
                        />
                    </>
                )}
                <rect 
                    x={coords.x} 
                    y={coords.y} 
                    width={48} 
                    height={48} 
                    rx={8} 
                    className={`transition-colors duration-300 ${highlightClass}`}
                    style={{ filter: filterEffect }}
                />
                <text 
                    x={coords.x + 24} 
                    y={coords.y + 29} 
                    textAnchor="middle" 
                    className={`font-sans font-bold text-base select-none uppercase ${textClass}`}
                >
                    {char}
                </text>
                {/* Bump on f & j keys */}
                {(isF || isJ) && (
                    <line 
                        x1={coords.x + 18} 
                        y1={coords.y + 38} 
                        x2={coords.x + 30} 
                        y2={coords.y + 38} 
                        stroke={isHighlighted ? '#bfdbfe' : '#94a3b8'} 
                        strokeWidth={2} 
                        strokeLinecap="round"
                    />
                )}
            </g>
        );
    };

    const isSpaceExpected = expectedChar === ' ';

    // Helper to get which hand/finger is highlighted
    const expectedFinger = expectedChar ? getFingerForKey(expectedChar) : null;
    const anchorFinger = anchorKey ? getFingerForKey(anchorKey) : null;

    return (
        <div className="w-full max-w-3xl mx-auto bg-slate-50 p-6 rounded-2xl border border-slate-100 shadow-inner relative flex justify-center items-center mt-6">
            <svg viewBox="0 0 800 480" className="w-full h-auto">
                {/* Keyboard Background Panel */}
                <rect x={70} y={30} width={660} height={252} rx={16} fill="#f1f5f9" stroke="#e2e8f0" strokeWidth={2} />

                {/* Row 1 Keys */}
                {row1.map(renderKey)}

                {/* Row 2 Keys */}
                {row2.map(renderKey)}

                {/* Row 3 Keys */}
                {row3.map(renderKey)}

                {/* Space Bar Key */}
                <g>
                    {isSpaceExpected && (
                        <rect 
                            x={260 - 8} 
                            y={218 - 8} 
                            width={240 + 16} 
                            height={48 + 16} 
                            rx={12} 
                            fill="rgba(37, 99, 225, 0.12)" 
                            className="motion-safe:animate-pulse"
                        />
                    )}
                    <rect 
                        x={260} 
                        y={218} 
                        width={240} 
                        height={48} 
                        rx={8} 
                        className={`transition-colors duration-300 ${
                            isSpaceExpected 
                                ? 'fill-blue-600 stroke-blue-800 stroke-2' 
                                : 'fill-white stroke-slate-300'
                        }`}
                        style={{ filter: isSpaceExpected ? 'drop-shadow(0 4px 6px rgba(37,99,235,0.3))' : '' }}
                    />
                    {isSpaceExpected && (
                        <text 
                            x={380} 
                            y={247} 
                            textAnchor="middle" 
                            className="font-sans font-bold text-xs select-none fill-white uppercase tracking-wider"
                        >
                            espacio
                        </text>
                    )}
                </g>

                {/* Left Hand Outline */}
                <path 
                    d="M100,480 C110,400 120,330 135,310 C130,270 135,225 142,210 C146,200 152,200 154,210 C160,240 165,280 170,300 C175,260 185,210 195,195 C200,185 208,185 210,195 C215,230 220,275 225,295 C230,250 240,200 252,190 C258,180 266,180 268,190 C273,230 276,270 278,290 C285,240 295,200 308,195 C314,188 322,188 324,195 C328,225 320,270 310,310 C320,310 330,290 342,275 C348,268 355,272 355,280 C350,300 330,340 300,380 C270,410 260,450 250,480"
                    fill="none" 
                    stroke="#cbd5e1" 
                    strokeWidth={2} 
                    strokeLinejoin="round"
                    className="opacity-70"
                />
                
                {/* Right Hand Outline */}
                <path 
                    d="M700,480 C690,400 680,330 665,310 C670,270 665,225 658,210 C654,200 648,200 646,210 C640,240 635,280 630,300 C625,260 615,210 605,195 C600,185 592,185 590,195 C585,230 580,275 575,295 C570,250 560,200 548,190 C542,180 534,180 532,190 C527,230 524,270 522,290 C515,240 505,200 492,195 C486,188 478,188 476,195 C472,225 480,270 490,310 C480,310 470,290 458,275 C452,268 445,272 445,280 C450,300 470,340 500,380 C530,410 540,450 550,480"
                    fill="none" 
                    stroke="#cbd5e1" 
                    strokeWidth={2} 
                    strokeLinejoin="round"
                    className="opacity-70"
                />

                {/* Finger Highlights */}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'L-Pinky', 'M135,310 C130,270 135,225 142,210 C146,200 152,200 154,210 C160,240 165,280 170,300')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'L-Ring', 'M170,300 C175,260 185,210 195,195 C200,185 208,185 210,195 C215,230 220,275 225,295')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'L-Middle', 'M225,295 C230,250 240,200 252,190 C258,180 266,180 268,190 C273,230 276,270 278,290')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'L-Index', 'M278,290 C285,240 295,200 308,195 C314,188 322,188 324,195 C328,225 320,270 310,310')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'Thumb', 'M342,275 C348,268 355,272 355,280 C350,300 330,340 300,380', true)}

                {renderFingerHighlight(expectedFinger, anchorFinger, 'Thumb', 'M458,275 C452,268 445,272 445,280 C450,300 470,340 500,380', false)}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'R-Index', 'M522,290 C515,240 505,200 492,195 C486,188 478,188 476,195 C472,225 480,270 490,310')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'R-Middle', 'M575,295 C570,250 560,200 548,190 C542,180 534,180 532,190 C527,230 524,270 522,290')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'R-Ring', 'M630,300 C625,260 615,210 605,195 C600,185 592,185 590,195 C585,230 580,275 575,295')}
                {renderFingerHighlight(expectedFinger, anchorFinger, 'R-Pinky', 'M665,310 C670,270 665,225 658,210 C654,200 648,200 646,210 C640,240 635,280 630,300')}
            </svg>
        </div>
    );
});

const TRAINING_SECTIONS = Object.entries(
    TRAINING_LESSONS.reduce((acc, l) => {
        if (!acc[l.section]) acc[l.section] = [];
        acc[l.section].push(l);
        return acc;
    }, {})
);

function buildReinforcementLesson(keys) {
    const patterns = [];
    for (let i = 0; i < 16; i++) {
        let word = "";
        const len = Math.floor(Math.random() * 3) + 3;
        for (let j = 0; j < len; j++) {
            const char = keys[Math.floor(Math.random() * keys.length)];
            word += (Math.random() > 0.8 && char.toLowerCase() !== char.toUpperCase()) ? char.toUpperCase() : char;
        }
        patterns.push(word);
    }
    return {
        id: 999,
        title: `Refuerzo: Teclas (${keys.join(', ').toUpperCase()})`,
        text: patterns.join(' '),
        section: 'Práctica Personalizada'
    };
}

const Entrenamiento = ({ history: rawHistory, onAddHistory, theme }) => {
    const history = useMemo(() => Array.isArray(rawHistory) ? rawHistory : [], [rawHistory]);
    const [lessonId, setLessonId] = useState(1);
    const [phase, setPhase] = useState('menu'); // menu, typing, results, replay, intro
    const [soundMuted, setSoundMuted] = useState(false);
    
    // Typing state
    const [typedCount, setTypedCount] = useState(0); 
    const [errors, setErrors] = useState(0);
    const [startTime, setStartTime] = useState(null);
    const startTimeRef = useRef(null);
    const [metrics, setMetrics] = useState(null);
    const [replayData, setReplayData] = useState(null);
    const [charsWithErrors, setCharsWithErrors] = useState({});
    const [introStep, setIntroStep] = useState(1); // 1, 2, 3
    const [isHoldingRequiredKey, setIsHoldingRequiredKey] = useState(false);
    const [ambientEnabled, setAmbientEnabled] = useState(false);
    const [fontSizeClass, setFontSizeClass] = useState('text-2xl'); // text-lg, text-2xl, text-3xl
    const [customReinforcementLesson, setCustomReinforcementLesson] = useState(null);
    const [isFocusLost, setIsFocusLost] = useState(false);
    const ambientRef = useRef(null);
    const errorFlashTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (errorFlashTimerRef.current) {
                clearTimeout(errorFlashTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        window.isTypingActive = (phase === 'typing' && typedCount > 0);
        return () => {
            window.isTypingActive = false;
        };
    }, [phase, typedCount]);

    // Mapa de calor acumulado de errores por tecla
    const keyErrorMap = useMemo(() => {
        const map = {};
        history.forEach(attempt => {
            if (attempt && attempt.errorIndices && attempt.text) {
                Object.keys(attempt.errorIndices).forEach(idx => {
                    const char = attempt.text[parseInt(idx)];
                    if (char && char !== ' ') {
                        const c = char.toLowerCase();
                        map[c] = (map[c] || 0) + 1;
                    }
                });
            }
        });
        return map;
    }, [history]);

    const weakestKeys = useMemo(() => {
        return Object.entries(keyErrorMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([key, count]) => ({ key, count }));
    }, [keyErrorMap]);

    const startCustomReinforcement = () => {
        if (weakestKeys.length === 0) return;
        const keys = weakestKeys.map(k => k.key);
        const customObj = buildReinforcementLesson(keys);
        setCustomReinforcementLesson(customObj);
        setLessonId(999);
        setTypedCount(0);
        setErrors(0);
        setStartTime(null);
        startTimeRef.current = null;
        setCharsWithErrors({});
        setIsHoldingRequiredKey(false);
        setPhase('typing');
    };

    // Indexación O(1) de historial por lección
    const historyByLesson = useMemo(() => {
        const map = new Map();
        for (const h of history) {
            if (h && typeof h.lessonId !== 'undefined' && h.lessonId !== null) {
                const numKey = Number(h.lessonId);
                const normalizedId = !Number.isNaN(numKey) ? numKey : h.lessonId;
                let list = map.get(normalizedId);
                if (!list) {
                    list = [];
                    map.set(normalizedId, list);
                }
                list.push(h);
            }
        }
        return map;
    }, [history]);

    // Timeline filter states
    const allAttempts = useMemo(() => {
        const numKey = Number(lessonId);
        const normalizedId = !Number.isNaN(numKey) ? numKey : lessonId;
        return historyByLesson.get(normalizedId) || [];
    }, [historyByLesson, lessonId]);

    const [startIndex, setStartIndex] = useState(0);
    const [endIndex, setEndIndex] = useState(0);

    // Keep range in sync when lessonId or allAttempts changes
    useEffect(() => {
        const timer = setTimeout(() => {
            if (allAttempts.length > 0) {
                setStartIndex(Math.max(0, allAttempts.length - 15)); // default to last 15
                setEndIndex(allAttempts.length - 1);
            } else {
                setStartIndex(0);
                setEndIndex(0);
            }
        }, 0);
        return () => {
            clearTimeout(timer);
        };
    }, [lessonId, allAttempts.length]);

    const filteredAttempts = useMemo(() => {
        return allAttempts.slice(startIndex, endIndex + 1);
    }, [allAttempts, startIndex, endIndex]);

    // Reverse chronological order for the table
    const filteredTableAttempts = useMemo(() => {
        return [...filteredAttempts].reverse();
    }, [filteredAttempts]);

    // Ambient typing sound effect
    useEffect(() => {
        if (phase === 'typing' && ambientEnabled) {
            const ambient = createAmbientTyping();
            ambientRef.current = ambient;
            ambient.start();
            return () => { ambient.stop(); ambientRef.current = null; };
        } else {
            if (ambientRef.current) { ambientRef.current.stop(); ambientRef.current = null; }
        }
    }, [phase, ambientEnabled]);

    useEffect(() => {
        const handleBlur = () => {
            if (lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) {
                setIsHoldingRequiredKey(false);
            }
        };
        window.addEventListener('blur', handleBlur);
        return () => window.removeEventListener('blur', handleBlur);
    }, [lessonId]);

    const lesson = customReinforcementLesson || TRAINING_LESSONS.find(l => l.id === lessonId) || TRAINING_LESSONS[0];
    const containerRef = useRef(null);

    // Auto-focus container al iniciar la lección o cambiar de paso en la intro
    useEffect(() => {
        if ((phase === 'typing' || phase === 'intro') && containerRef.current) {
            containerRef.current.focus();
        }
    }, [phase, introStep]);

    const handleIntroKeyDown = (e) => {
        if (phase !== 'intro') return;

        // Ignorar composición IME y teclas muertas (acentos en ES/LATAM)
        if (
            e.isComposing ||
            e.key === 'Dead' ||
            e.key === 'Process' ||
            e.key === 'Unidentified' ||
            e.key === 'Shift' ||
            e.key === 'Control' ||
            e.key === 'Alt' ||
            e.key === 'Meta' ||
            e.key === 'CapsLock'
        ) return;

        // Prevent browser scrolling with space bar
        if (e.key === ' ') e.preventDefault();

        const expectedKeyStep1 = lessonId === 26 ? 'e' : (lessonId === 51 ? 'v' : (lessonId === 41 ? 't' : (lessonId === 38 ? 'q' : (lessonId === 34 ? 'w' : (lessonId === 23 ? 'r' : (lessonId === 5 ? 'd' : (lessonId === 9 ? 's' : (lessonId === 12 ? 'a' : (lessonId === 18 ? 'g' : 'f')))))))));
        const expectedKeyStep2 = lessonId === 26 ? 'i' : (lessonId === 51 ? 'm' : (lessonId === 41 ? 'p' : (lessonId === 38 ? 'y' : (lessonId === 34 ? 'o' : (lessonId === 23 ? 'u' : (lessonId === 5 ? 'k' : (lessonId === 9 ? 'l' : (lessonId === 12 ? 'ñ' : (lessonId === 18 ? 'h' : 'j')))))))));

        if (introStep === 1) {
            if (e.key.toLowerCase() === expectedKeyStep1) {
                playTypingSound(true, soundMuted);
                setIntroStep(2);
            } else {
                playTypingSound(false, soundMuted);
            }
        } else if (introStep === 2) {
            if (e.key.toLowerCase() === expectedKeyStep2) {
                playTypingSound(true, soundMuted);
                setIntroStep(3);
            } else {
                playTypingSound(false, soundMuted);
            }
        } else if (introStep === 3) {
            if (e.key === ' ') {
                playTypingSound(true, soundMuted);
                // Start typing test
                setTypedCount(0);
                setErrors(0);
                setStartTime(null);
                startTimeRef.current = null;
                setCharsWithErrors({});
                setPhase('typing');
            } else {
                playTypingSound(false, soundMuted);
            }
        }
    };

    const handleKeyDown = (e) => {
        if (phase !== 'typing') return;
        
        // Ignorar composición IME, teclas muertas (acentos) y modificadoras
        if (
            e.isComposing ||
            e.key === 'Dead' ||
            e.key === 'Process' ||
            e.key === 'Unidentified' ||
            e.key === 'Shift' ||
            e.key === 'Control' ||
            e.key === 'Alt' ||
            e.key === 'Meta' ||
            e.key === 'CapsLock'
        ) return;

        // hold key logic for lesson 16, 17, 31, 32, 47 & 48
        if (lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) {
            const requiredKey = (lessonId === 16 || lessonId === 31 || lessonId === 47) ? 'j' : 'f';
            if (e.key.toLowerCase() === requiredKey) {
                if (!isHoldingRequiredKey) {
                    setIsHoldingRequiredKey(true);
                }
                return; // don't count the anchor key as typed character
            }
            if (!isHoldingRequiredKey) {
                playTypingSound(false, soundMuted);
                return;
            }
        }

        if (e.key === ' ') e.preventDefault(); // Prevenir desplazamiento de pantalla

        const expectedChar = lesson.text[typedCount];

        if (!startTimeRef.current) {
            const now = Date.now();
            startTimeRef.current = now;
            setStartTime(now);
        }

        if (e.key === expectedChar) {
            // Reproducir sonido de acierto
            playTypingSound(true, soundMuted);
            
            const newCount = typedCount + 1;
            setTypedCount(newCount);
            
            // ¿Completó todo el texto?
            if (newCount === lesson.text.length) {
                const endTime = Date.now();
                const effectiveStart = startTimeRef.current || startTime || endTime;
                const durationSecs = Math.max(0.5, (endTime - effectiveStart) / 1000);
                const totalChars = lesson.text.length;
                
                const wpm = (totalChars / 5) / (durationSecs / 60);
                const precision = Math.max(0, ((totalChars - errors) / totalChars) * 100);

                let calculatedStars = 1;
                if (precision >= 98) calculatedStars = 5;
                else if (precision >= 95) calculatedStars = 4;
                else if (precision >= 90) calculatedStars = 3;
                else if (precision >= 80) calculatedStars = 2;

                const attemptId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
                    ? crypto.randomUUID()
                    : ('attempt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9));

                const newResult = {
                    id: attemptId,
                    lessonId: lesson.id,
                    lessonTitle: lesson.title,
                    timestamp: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) + ' - ' + new Date().toLocaleDateString('es-AR', {day: 'numeric', month: 'short'}),
                    timeOnly: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
                    wpm: Math.round(wpm),
                    precision: Math.round(precision),
                    stars: calculatedStars,
                    duration: durationSecs,
                    correctChars: totalChars,
                    errorChars: errors,
                    text: lesson.text,
                    errorIndices: charsWithErrors
                };

                // Agregar al historial de la sesión
                onAddHistory(newResult);

                setMetrics({
                    id: attemptId,
                    timestamp: newResult.timestamp,
                    wpm, 
                    precision, 
                    duration: durationSecs, 
                    text: lesson.text,
                    correctChars: totalChars,
                    errorChars: errors,
                    errorIndices: charsWithErrors
                });
                setIsHoldingRequiredKey(false);
                setStartTime(null);
                startTimeRef.current = null;
                setPhase('results');
            }
        } else {
            // Reproducir sonido de error
            playTypingSound(false, soundMuted);
            setErrors(e => e + 1);
            setCharsWithErrors(prev => ({ ...prev, [typedCount]: true }));
            
            // Retroalimentación visual rápida de parpadeo de error
            if (containerRef.current) {
                containerRef.current.classList.add('bg-red-50');
                if (errorFlashTimerRef.current) {
                    clearTimeout(errorFlashTimerRef.current);
                }
                errorFlashTimerRef.current = setTimeout(() => {
                    containerRef.current?.classList.remove('bg-red-50');
                    errorFlashTimerRef.current = null;
                }, 120);
            }
        }
    };

    const handleKeyUp = (e) => {
        if (phase !== 'typing') return;
        if (lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) {
            const requiredKey = (lessonId === 16 || lessonId === 31 || lessonId === 47) ? 'j' : 'f';
            if (e.key.toLowerCase() === requiredKey) {
                setIsHoldingRequiredKey(false);
            }
        }
    };

    const startLesson = (id) => {
        setCustomReinforcementLesson(null);
        setLessonId(id);
        setTypedCount(0);
        setErrors(0);
        setStartTime(null);
        startTimeRef.current = null;
        setCharsWithErrors({});
        setIsHoldingRequiredKey(false);
        
        if (id === 2 || id === 5 || id === 9 || id === 12 || id === 18 || id === 23 || id === 26 || id === 34 || id === 38 || id === 41 || id === 51) {
            setIntroStep(1);
            setPhase('intro');
        } else {
            setPhase('typing');
        }
    };


    const handleRetryLesson = () => {
        if (lessonId === 999) {
            if (weakestKeys.length > 0) {
                startCustomReinforcement();
            } else if (customReinforcementLesson) {
                setTypedCount(0);
                setErrors(0);
                setStartTime(null);
                startTimeRef.current = null;
                setCharsWithErrors({});
                setIsHoldingRequiredKey(false);
                setPhase('typing');
            } else {
                setPhase('menu');
            }
            return;
        }
        startLesson(lessonId);
    };

    const handlePlayReplay = (attempt) => {
        setReplayData(attempt);
        setPhase('replay');
    };

    return (
        <div className="w-full max-w-7xl mx-auto">
            
            {phase === 'menu' && (
                <div className="w-full bg-white p-8 rounded-2xl shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between mb-6 border-b pb-4">
                        <div className="flex items-center">
                            <div className="bg-blue-100 p-3 rounded-full text-blue-600 mr-4">
                                <Award className="w-8 h-8" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-gray-800">Curso Guiado de Dedos</h2>
                                <p className="text-gray-500">Mecanografía al tacto. Adquiere memoria muscular presionando la tecla sugerida.</p>
                            </div>
                        </div>
                        {/* Botón Sonido global */}
                        <button 
                            type="button"
                            onClick={() => setSoundMuted(!soundMuted)}
                            className={`p-3 rounded-full border transition-all ${!soundMuted ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-gray-100 text-gray-400'}`}
                            title={soundMuted ? "Activar Sonido" : "Silenciar"}
                            aria-label={soundMuted ? "Activar sonido de teclas" : "Silenciar sonido de teclas"}
                        >
                            {soundMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                        </button>
                    </div>
                    
                    {/* Panel de Mapa de Calor de Errores */}
                    {Object.keys(keyErrorMap).length > 0 && (
                        <div className="bg-slate-50 dark:bg-slate-900/60 p-6 rounded-2xl border border-slate-200 dark:border-white/10 mb-8 space-y-4">
                            <div className="flex flex-wrap justify-between items-center gap-3">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center">
                                        <Flame className="w-5 h-5 mr-2 text-amber-500" />
                                        Mapa de Calor de Errores (Heatmap del Teclado)
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Basado en tus intentos previos. Las teclas con fallas se destacan para ayudarte a reforzar memoria muscular.
                                    </p>
                                </div>
                                {weakestKeys.length > 0 && (
                                    <button
                                        onClick={startCustomReinforcement}
                                        className="px-4 py-2 bg-gradient-to-r from-amber-500 to-red-500 hover:from-amber-600 hover:to-red-600 text-white text-xs font-bold rounded-xl shadow flex items-center transition-all cursor-pointer"
                                    >
                                        <Zap className="w-4 h-4 mr-1.5" />
                                        Entrenar Teclas Débiles ({weakestKeys.map(k => k.key.toUpperCase()).join(', ')})
                                    </button>
                                )}
                            </div>

                            <div className="flex flex-col items-center gap-1.5 overflow-x-auto py-2">
                                {[
                                    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
                                    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'],
                                    ['z', 'x', 'c', 'v', 'b', 'n', 'm']
                                ].map((row, rIdx) => (
                                    <div key={rIdx} className="flex gap-1.5 justify-center">
                                        {row.map(char => {
                                            const errCount = keyErrorMap[char] || 0;
                                            let heatClass = "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700";
                                            if (errCount >= 6) {
                                                heatClass = "bg-red-500 text-white border-red-600 font-black shadow";
                                            } else if (errCount >= 3) {
                                                heatClass = "bg-amber-400 text-amber-950 border-amber-500 font-bold";
                                            } else if (errCount >= 1) {
                                                heatClass = "bg-yellow-100 text-yellow-900 border-yellow-300 font-medium";
                                            }

                                            return (
                                                <div
                                                    key={char}
                                                    className={`w-9 h-10 sm:w-11 sm:h-11 rounded-lg border flex flex-col items-center justify-center relative select-none transition-transform hover:scale-105 ${heatClass}`}
                                                    title={`Tecla '${char.toUpperCase()}': ${errCount} error${errCount === 1 ? '' : 'es'}`}
                                                >
                                                    <span className="text-xs sm:text-sm font-mono uppercase leading-none">{char}</span>
                                                    {errCount > 0 && (
                                                        <span className="text-[9px] opacity-90 leading-none mt-0.5">
                                                            {errCount}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    
                    <div className="space-y-10">
                        {TRAINING_SECTIONS.map(([sectionName, lessons]) => (
                            <div key={sectionName} className="border-t pt-8 first:border-t-0 first:pt-0">
                                <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center">
                                    <span className="w-2.5 h-6 bg-blue-600 rounded-full mr-3 inline-block"></span>
                                    {sectionName}
                                </h3>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                                    {lessons.map((l) => {
                                        const attempts = historyByLesson.get(l.id) || [];
                                        const bestStars = attempts.reduce((max, curr) => curr.stars > max ? curr.stars : max, 0);
                                        const completed = attempts.length > 0;
                                        
                                        // Determinar el elemento central visual
                                        let centerEl;
                                        if (l.id === 1) {
                                            centerEl = <BookOpen className="w-9 h-9 text-blue-500" />;
                                        } else if (l.title.includes("Teclas")) {
                                            const keysText = l.title.replace("Teclas ", "").replace(" & ", "").replace(" y ", "");
                                            centerEl = (
                                                <div className="flex flex-col items-center">
                                                    <span className="text-xl font-black text-slate-700 tracking-wide font-mono leading-none">{keysText}</span>
                                                    <div className="w-8 h-4 border border-slate-300 bg-slate-100 rounded-sm mt-1.5 shadow-sm flex items-center justify-center">
                                                        <div className="w-4 h-1 bg-slate-300 rounded-full opacity-60"></div>
                                                    </div>
                                                </div>
                                            );
                                        } else if (l.title.includes("Revisión")) {
                                            const keysText = l.title.replace("Revisión: ", "").replace("Base + ", "").replace("Fila ", "");
                                            centerEl = (
                                                <div className="relative flex flex-col items-center justify-center">
                                                    <Search className="w-9 h-9 text-amber-500" />
                                                    <span className="text-[10px] font-bold text-slate-500 font-mono mt-1">{keysText.substring(0, 5)}</span>
                                                </div>
                                            );
                                        } else if (l.title.includes("Práctica") || l.title.includes("Primeras")) {
                                            centerEl = <Clock className="w-9 h-9 text-green-600" />;
                                        } else if (l.title.includes("Postura") || l.title.includes("Piensa")) {
                                            centerEl = <User className="w-9 h-9 text-indigo-500" />;
                                        } else if (l.title.includes("descanso")) {
                                            centerEl = <Coffee className="w-9 h-9 text-amber-700" />;
                                        } else if (l.section === "Palabras desafiantes 1") {
                                            centerEl = (
                                                <span className="text-sm font-bold text-slate-600 font-mono bg-slate-100 px-2 py-1 rounded border border-slate-200 shadow-sm leading-tight text-center">
                                                    {l.title}
                                                </span>
                                            );
                                        } else {
                                            centerEl = <Keyboard className="w-9 h-9 text-slate-500" />;
                                        }

                                        const handleOpenCard = () => {
                                            if (completed) {
                                                const latestAttempt = attempts[attempts.length - 1];
                                                setLessonId(l.id);
                                                setMetrics(latestAttempt);
                                                setPhase('results');
                                            } else {
                                                startLesson(l.id);
                                            }
                                        };

                                        return (
                                            <div 
                                                key={l.id}
                                                role="button"
                                                tabIndex={0}
                                                aria-label={`Lección ${l.id}: ${l.title}${completed ? ' (Completada)' : ''}`}
                                                onClick={handleOpenCard}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        handleOpenCard();
                                                    }
                                                }}
                                                className={`
                                                    relative flex flex-col justify-between p-4 bg-white border rounded-xl 
                                                    shadow-sm hover:shadow-md hover:border-blue-300 transition-all duration-200 
                                                    cursor-pointer select-none group aspect-square
                                                    ${completed ? 'border-green-200 bg-green-50/10' : 'border-slate-200'}
                                                `}
                                            >
                                                {/* Cabecera de la Tarjeta */}
                                                <div className="flex justify-between items-center w-full">
                                                    <span className="text-slate-400 font-bold text-xs">{l.id}</span>
                                                    {completed && <CheckCircle className="w-4 h-4 text-green-600" />}
                                                </div>

                                                {/* Icono/Contenido Visual Central */}
                                                <div className="flex-1 flex items-center justify-center my-2 group-hover:scale-105 transition-transform duration-200">
                                                    {centerEl}
                                                </div>

                                                {/* Pie de la Tarjeta */}
                                                <div className="w-full">
                                                    <h4 className="text-[11px] font-bold text-slate-700 truncate leading-tight mb-1" title={l.title}>
                                                        {l.title}
                                                    </h4>
                                                    <div className="h-4 flex items-center justify-center">
                                                        {completed && bestStars > 0 ? (
                                                            <div className="flex justify-center text-yellow-400">
                                                                {[1, 2, 3, 4, 5].map(starNum => (
                                                                    <Star 
                                                                        key={starNum} 
                                                                        className={`w-3.5 h-3.5 ${starNum <= bestStars ? 'fill-yellow-400 text-yellow-400' : 'text-slate-200'}`} 
                                                                    />
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span 
                                                                className="text-[10px] text-blue-600 font-bold opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"
                                                            >
                                                                ENTRENAR
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {phase === 'intro' && (
                <div 
                    ref={containerRef}
                    data-typing-container="true"
                    tabIndex="0"
                    onKeyDown={handleIntroKeyDown}
                    onFocus={() => setIsFocusLost(false)}
                    onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                            setIsFocusLost(true);
                        }
                    }}
                    className="w-full focus:outline-none flex flex-col items-center py-10 px-8 transition-colors rounded-xl bg-white shadow-sm border border-gray-200"
                >
                    {/* Header */}
                    <div className="flex justify-between w-full mb-8 text-gray-500 font-bold uppercase tracking-wider text-xs border-b pb-4">
                        <span className="text-blue-700">Introducción de nuevas teclas {introStep === 3 ? '/ Bien hecho' : ''}</span>
                        <div className="flex items-center space-x-4">
                            <div className="flex items-center space-x-2 bg-slate-50 dark:bg-black/20 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 shadow-sm select-none">
                                {soundMuted ? (
                                    <VolumeX className="w-3.5 h-3.5 text-gray-400" />
                                ) : (
                                    <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                )}
                                <div 
                                    role="switch"
                                    aria-checked={!soundMuted}
                                    aria-label={soundMuted ? "Activar sonido de teclas" : "Silenciar teclas"}
                                    tabIndex={0}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSoundMuted(!soundMuted);
                                        containerRef.current?.focus();
                                        setIsFocusLost(false);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setSoundMuted(!soundMuted);
                                            containerRef.current?.focus();
                                            setIsFocusLost(false);
                                        }
                                    }}
                                    className="relative w-8 h-4.5 rounded-full transition-colors cursor-pointer flex items-center border border-transparent"
                                    style={{ backgroundColor: !soundMuted ? '#3b82f6' : '#cbd5e1' }}
                                    title={soundMuted ? "Activar sonido de teclas" : "Silenciar teclas"}
                                >
                                    <div 
                                        className="absolute w-3.5 h-3.5 bg-white rounded-full transition-transform shadow-sm"
                                        style={{ transform: `translateX(${!soundMuted ? '14px' : '2px'})` }}
                                    ></div>
                                </div>
                            </div>
                            <button type="button" onClick={() => { setStartTime(null); startTimeRef.current = null; setIsHoldingRequiredKey(false); setPhase('menu'); }} className="hover:text-red-500 font-semibold cursor-pointer">Abandonar</button>
                        </div>
                    </div>

                    {isFocusLost && (
                        <div
                            onClick={() => containerRef.current?.focus()}
                            className="mb-4 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-lg cursor-pointer select-none"
                        >
                            El área de práctica perdió el foco. Haz clic aquí para continuar tecleando.
                        </div>
                    )}

                    {/* Step descriptions */}
                    <div className="text-center max-w-2xl mx-auto mb-8 min-h-[90px] flex flex-col justify-center items-center">
                        {introStep === 1 && (
                            <h3 className="text-2xl font-semibold text-gray-700 leading-relaxed flex items-center flex-wrap justify-center gap-2">
                                Escribe la tecla 
                                <span className="inline-flex items-center justify-center w-10 h-10 bg-blue-600 text-white font-bold rounded-lg shadow-md border-b-4 border-blue-800 text-lg select-none">
                                    {lessonId === 26 ? 'e' : (lessonId === 51 ? 'v' : (lessonId === 41 ? 't' : (lessonId === 38 ? 'q' : (lessonId === 34 ? 'w' : (lessonId === 23 ? 'r' : (lessonId === 5 ? 'd' : (lessonId === 9 ? 's' : (lessonId === 12 ? 'a' : (lessonId === 18 ? 'g' : 'f')))))))))}
                                </span> 
                                con tu dedo {lessonId === 5 || lessonId === 26 ? 'medio' : (lessonId === 9 || lessonId === 34 ? 'anular' : (lessonId === 12 || lessonId === 38 ? 'meñique' : 'índice'))} izquierdo.
                            </h3>
                        )}
                        {introStep === 2 && (
                            <h3 className="text-2xl font-semibold text-gray-700 leading-relaxed flex items-center flex-wrap justify-center gap-2">
                                Escribe la tecla 
                                <span className="inline-flex items-center justify-center w-10 h-10 bg-blue-600 text-white font-bold rounded-lg shadow-md border-b-4 border-blue-800 text-lg select-none">
                                    {lessonId === 26 ? 'i' : (lessonId === 51 ? 'm' : (lessonId === 41 ? 'p' : (lessonId === 38 ? 'y' : (lessonId === 34 ? 'o' : (lessonId === 23 ? 'u' : (lessonId === 5 ? 'k' : (lessonId === 9 ? 'l' : (lessonId === 12 ? 'ñ' : (lessonId === 18 ? 'h' : 'j')))))))))}
                                </span> 
                                con tu dedo {lessonId === 5 || lessonId === 26 ? 'medio' : (lessonId === 9 || lessonId === 34 ? 'anular' : (lessonId === 12 || lessonId === 41 ? 'meñique' : 'índice'))} derecho.
                            </h3>
                        )}
                        {introStep === 3 && (
                            <div className="space-y-4">
                                <h3 className="text-xl font-medium text-gray-600 leading-relaxed max-w-lg mx-auto">
                                    Ahora vamos a practicar tecleando las teclas <span className="inline-flex items-center justify-center w-7 h-7 bg-blue-600 text-white font-bold rounded border-b-2 border-blue-800 text-xs shadow-sm">{lessonId === 26 ? 'e' : (lessonId === 51 ? 'v' : (lessonId === 41 ? 't' : (lessonId === 38 ? 'q' : (lessonId === 34 ? 'w' : (lessonId === 23 ? 'r' : (lessonId === 5 ? 'd' : (lessonId === 9 ? 's' : (lessonId === 12 ? 'a' : (lessonId === 18 ? 'g' : 'f')))))))))}</span> y <span className="inline-flex items-center justify-center w-7 h-7 bg-blue-600 text-white font-bold rounded border-b-2 border-blue-800 text-xs shadow-sm">{lessonId === 26 ? 'i' : (lessonId === 51 ? 'm' : (lessonId === 41 ? 'p' : (lessonId === 38 ? 'y' : (lessonId === 34 ? 'o' : (lessonId === 23 ? 'u' : (lessonId === 5 ? 'k' : (lessonId === 9 ? 'l' : (lessonId === 12 ? 'ñ' : (lessonId === 18 ? 'h' : 'j')))))))))}</span>. ¡Tómate tu tiempo y asegúrate de hacerlo lo mejor que puedas!
                                </h3>
                                <p className="text-2xl font-bold text-slate-800 mt-4 flex items-center justify-center gap-2">
                                    Presiona 
                                    <span className="inline-flex items-center justify-center px-4 h-9 bg-blue-600 text-white font-bold rounded-lg shadow-md border-b-4 border-blue-800 text-sm select-none">espacio</span> 
                                    para empezar.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* SVG Graphic with keyboard & hands */}
                    <div className="w-full max-w-3xl mx-auto bg-slate-50 p-6 rounded-2xl border border-slate-100 shadow-inner relative flex justify-center items-center">
                        <HandsKeyboardIntro step={introStep} lessonId={lessonId} />
                    </div>
                </div>
            )}

            {phase === 'typing' && (
                <div 
                    ref={containerRef}
                    data-typing-container="true"
                    tabIndex="0"
                    onKeyDown={handleKeyDown}
                    onKeyUp={handleKeyUp}
                    onFocus={() => setIsFocusLost(false)}
                    onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                            setIsFocusLost(true);
                        }
                    }}
                    className="w-full focus:outline-none flex flex-col items-center py-6 px-8 transition-colors rounded-xl bg-white shadow-sm border border-gray-200 relative"
                >
                    {/* Hold key overlay for Lesson 16, 17, 31, 32, 47 and 48 */}
                    {(lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) && !isHoldingRequiredKey && (
                        <div 
                            onClick={() => containerRef.current?.focus()}
                            className="absolute inset-0 bg-slate-950/90 backdrop-blur-[1.5px] z-50 flex flex-col items-center justify-start pt-16 px-8 rounded-xl transition-all duration-300 cursor-pointer"
                        >
                            <h2 className="text-3xl font-bold text-white text-center mb-8 flex items-center gap-3 select-none">
                                Mantén presionada la tecla 
                                <span className="inline-flex items-center justify-center w-12 h-12 bg-white text-slate-900 font-bold rounded-xl shadow-lg text-xl border-b-4 border-slate-300">
                                    {(lessonId === 16 || lessonId === 31 || lessonId === 47) ? 'j' : 'f'}
                                </span> 
                                mientras escribes esta lección.
                            </h2>
                        </div>
                    )}
                    <div className="flex justify-between w-full mb-6 text-gray-500 font-bold uppercase tracking-wider text-xs border-b pb-4">
                        <span className="text-blue-700">Lección {lesson.id}: {lesson.title}</span>
                        <div className="flex items-center space-x-4">
                            <div className="flex items-center space-x-4 bg-slate-50 dark:bg-black/20 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 shadow-sm select-none">
                                {/* Switch de Sonido */}
                                <div className="flex items-center space-x-2">
                                    {soundMuted ? (
                                        <VolumeX className="w-3.5 h-3.5 text-gray-400" />
                                    ) : (
                                        <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                    )}
                                    <div 
                                        role="switch"
                                        aria-checked={!soundMuted}
                                        aria-label={soundMuted ? "Activar sonido de teclas" : "Silenciar teclas"}
                                        tabIndex={0}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setSoundMuted(!soundMuted);
                                            containerRef.current?.focus();
                                            setIsFocusLost(false);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setSoundMuted(!soundMuted);
                                                containerRef.current?.focus();
                                                setIsFocusLost(false);
                                            }
                                        }}
                                        className="relative w-8 h-4.5 rounded-full transition-colors cursor-pointer flex items-center border border-transparent"
                                        style={{ backgroundColor: !soundMuted ? '#3b82f6' : '#cbd5e1' }}
                                        title={soundMuted ? "Activar sonido de teclas" : "Silenciar teclas"}
                                    >
                                        <div 
                                            className="absolute w-3.5 h-3.5 bg-white rounded-full transition-transform shadow-sm"
                                            style={{ transform: `translateX(${!soundMuted ? '14px' : '2px'})` }}
                                        ></div>
                                    </div>
                                </div>
                                <div className="w-px h-3.5 bg-gray-200 dark:bg-white/10"></div>
                                {/* Switch de Sala Examen */}
                                <div className="flex items-center space-x-2">
                                    <Users className={`w-3.5 h-3.5 ${ambientEnabled ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400'}`} />
                                    <span className="text-[10px] text-gray-500 dark:text-gray-400 font-semibold">Sala</span>
                                    <div 
                                        role="switch"
                                        aria-checked={ambientEnabled}
                                        aria-label={ambientEnabled ? "Desactivar ruido ambiental de sala de examen" : "Activar ruido ambiental de sala de examen"}
                                        tabIndex={0}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setAmbientEnabled(!ambientEnabled);
                                            containerRef.current?.focus();
                                            setIsFocusLost(false);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setAmbientEnabled(!ambientEnabled);
                                                containerRef.current?.focus();
                                                setIsFocusLost(false);
                                            }
                                        }}
                                        className="relative w-8 h-4.5 rounded-full transition-colors cursor-pointer flex items-center border border-transparent"
                                        style={{ backgroundColor: ambientEnabled ? '#6366f1' : '#cbd5e1' }}
                                        title={ambientEnabled ? "Desactivar ruido ambiental" : "Activar ruido ambiental (sala examen)"}
                                    >
                                        <div 
                                            className="absolute w-3.5 h-3.5 bg-white rounded-full transition-transform shadow-sm"
                                            style={{ transform: `translateX(${ambientEnabled ? '14px' : '2px'})` }}
                                        ></div>
                                    </div>
                                </div>
                                <div className="w-px h-3.5 bg-gray-200 dark:bg-white/10"></div>
                                {/* Controles de Tamaño de Letra */}
                                <div className="flex items-center space-x-1">
                                    <button 
                                        type="button"
                                        aria-label="Reducir tamaño de letra"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setFontSizeClass(prev => prev === 'text-3xl' ? 'text-2xl' : 'text-lg');
                                            containerRef.current?.focus();
                                            setIsFocusLost(false);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFontSizeClass(prev => prev === 'text-3xl' ? 'text-2xl' : 'text-lg');
                                                containerRef.current?.focus();
                                                setIsFocusLost(false);
                                            }
                                        }}
                                        className="p-1 text-gray-500 hover:text-blue-600 rounded text-xs font-bold"
                                        title="Reducir letra"
                                    >
                                        A-
                                    </button>
                                    <button 
                                        type="button"
                                        aria-label="Agrandar tamaño de letra"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setFontSizeClass(prev => prev === 'text-lg' ? 'text-2xl' : 'text-3xl');
                                            containerRef.current?.focus();
                                            setIsFocusLost(false);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFontSizeClass(prev => prev === 'text-lg' ? 'text-2xl' : 'text-3xl');
                                                containerRef.current?.focus();
                                                setIsFocusLost(false);
                                            }
                                        }}
                                        className="p-1 text-gray-500 hover:text-blue-600 rounded text-xs font-bold"
                                        title="Agrandar letra"
                                    >
                                        A+
                                    </button>
                                </div>
                            </div>
                            <button type="button" onClick={() => { setStartTime(null); startTimeRef.current = null; setIsHoldingRequiredKey(false); setPhase('menu'); }} className="hover:text-red-500 font-semibold cursor-pointer">Abandonar</button>
                        </div>
                    </div>

                    {isFocusLost && (
                        <div
                            onClick={() => containerRef.current?.focus()}
                            className="mb-3 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-lg cursor-pointer select-none"
                        >
                            El área de práctica perdió el foco. Haz clic aquí para continuar escribiendo.
                        </div>
                    )}

                    <TrainingCharStream
                        text={lesson.text}
                        typedCount={typedCount}
                        charsWithErrors={charsWithErrors}
                        fontSizeClass={fontSizeClass}
                    />

                    <div className="text-sm text-gray-500 mb-2 font-medium">
                        {(lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) ? (
                            <span className="text-orange-600 font-bold">
                                ¡Mantén presionada la tecla {(lessonId === 16 || lessonId === 31 || lessonId === 47) ? 'j' : 'f'}!
                            </span>
                        ) : (
                            "Presiona la tecla resaltada en tu teclado físico:"
                        )}
                    </div>

                    {(lessonId === 16 || lessonId === 17 || lessonId === 31 || lessonId === 32 || lessonId === 47 || lessonId === 48) ? (
                        <HandsKeyboardInteractive 
                            expectedChar={lesson.text[typedCount]} 
                            anchorKey={(lessonId === 16 || lessonId === 31 || lessonId === 47) ? 'j' : 'f'}
                        />
                    ) : (
                        <>
                            <KeyboardLayout expectedChar={lesson.text[typedCount]} />
                            <HandsGuide expectedChar={lesson.text[typedCount]} />
                        </>
                    )}
                </div>
            )}

            {phase === 'results' && (
                <ErrorBoundary
                    key="training-results-boundary"
                    resetKey={metrics?.id || lessonId}
                    fallbackTitle="Error al visualizar resultados del entrenamiento"
                    fallbackMessage="Ocurrió un inconveniente al generar los gráficos o tablas del intento. La práctica quedó guardada exitosamente."
                    onReset={() => setPhase('menu')}
                >
                    <div className="w-full">
                        <TrainingResultsUI 
                            metrics={metrics} 
                            onRetry={handleRetryLesson} 
                            onNext={() => {
                                const currentIndex = TRAINING_LESSONS.findIndex(l => l.id === lessonId);
                                if (currentIndex !== -1 && currentIndex + 1 < TRAINING_LESSONS.length) {
                                    startLesson(TRAINING_LESSONS[currentIndex + 1].id);
                                } else {
                                    setPhase('menu');
                                }
                            }} 
                            onBack={() => setPhase('menu')}
                            lessonAttempts={filteredTableAttempts} 
                            onPlayReplay={handlePlayReplay}
                            allAttempts={allAttempts}
                            startIndex={startIndex}
                            setStartIndex={setStartIndex}
                            endIndex={endIndex}
                            setEndIndex={setEndIndex}
                            filteredAttempts={filteredAttempts}
                        />
                        <Suspense fallback={<ChartsLoadingFallback />}>
                            <EvolutionCharts filteredAttempts={filteredAttempts} theme={theme} />
                        </Suspense>
                    </div>
                </ErrorBoundary>
            )}

            {phase === 'replay' && replayData && (
                <ErrorBoundary
                    key="training-replay-boundary"
                    resetKey={replayData?.id || replayData?.timestamp}
                    fallbackTitle="Error al reproducir la práctica"
                    fallbackMessage="No se pudo reconstruir la repetición visual del ejercicio. El historial permanece intacto."
                    onReset={() => setPhase('results')}
                >
                    <div className="w-full bg-white p-8 rounded-2xl shadow-sm border border-gray-200 text-center">
                        <div className="flex justify-between items-center mb-6 border-b pb-4">
                            <h3 className="font-bold text-gray-800 text-lg">Reproducción de Intento - Lección {replayData?.lessonId ?? ''}</h3>
                            <button onClick={() => setPhase('results')} className="text-blue-600 hover:text-blue-800 font-semibold flex items-center">
                                <ArrowLeft className="w-4 h-4 mr-1"/> Volver a Resultados
                            </button>
                        </div>
                        <div className="text-sm text-gray-500 mb-4">
                            Mostrando estadísticas registradas el {replayData?.timestamp || 'Fecha desconocida'}
                        </div>
                        <div className="bg-slate-50 p-6 rounded-xl border border-gray-100 font-mono text-xl mb-6 shadow-inner whitespace-pre-wrap break-all">
                            {(replayData?.text || '').split('').map((char, index) => {
                                const hasError = replayData?.errorIndices && replayData.errorIndices[index];
                                const charToShow = char === ' ' ? '␣' : char;
                                const charClass = hasError 
                                    ? "bg-red-100 text-red-700 border-b-2 border-red-500 font-semibold" 
                                    : "bg-green-50 text-green-700";
                                return (
                                    <span key={index} className={`${charClass} px-0.5 mx-[1px] rounded inline-block`}>
                                        {charToShow}
                                    </span>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-3 gap-6 max-w-md mx-auto mb-6">
                            <div className="p-4 bg-blue-50 rounded-xl border">
                                <span className="block text-xs text-gray-500 uppercase font-semibold">Velocidad</span>
                                <strong className="text-xl text-blue-700 tabular-nums">{Math.round(Number(replayData?.wpm) || 0)} PPM</strong>
                            </div>
                            <div className="p-4 bg-green-50 rounded-xl border">
                                <span className="block text-xs text-gray-500 uppercase font-semibold">Precisión</span>
                                <strong className="text-xl text-green-700 tabular-nums">{Math.round(Number(replayData?.precision) || 0)}%</strong>
                            </div>
                            <div className="p-4 bg-purple-50 rounded-xl border">
                                <span className="block text-xs text-gray-500 uppercase font-semibold">Duración</span>
                                <strong className="text-xl text-purple-700">{Math.round(Number(replayData?.duration) || 0)}s</strong>
                            </div>
                        </div>
                    </div>
                </ErrorBoundary>
            )}
        </div>
    );
};


// ==========================================
// 5. CARGA PEREZOSA - PREPARACIÓN TEÓRICA
// ==========================================
function ChartsLoadingFallback() {
    return (
        <div className="w-full bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-8 mt-8 shadow-sm flex flex-col items-center justify-center min-h-[220px] motion-safe:animate-pulse">
            <div className="w-9 h-9 rounded-full border-4 border-blue-200 dark:border-blue-900 border-t-blue-600 dark:border-t-blue-400 motion-safe:animate-spin mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Cargando gráficos de evolución...
            </p>
        </div>
    );
}

function TheoryLoadingFallback() {
    return (
        <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 shadow-sm flex flex-col items-center justify-center min-h-[360px] motion-safe:animate-pulse">
            <div className="w-12 h-12 rounded-full border-4 border-blue-200 dark:border-blue-900 border-t-blue-600 dark:border-t-blue-400 motion-safe:animate-spin mb-4" />
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Cargando Preparación Teórica...
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Inicializando módulo de estudio, extractor de PDF y síntesis de voz
            </p>
        </div>
    );
}

// ==========================================
// 6. COMPONENTE PRINCIPAL (APP)
// ==========================================
export default function App() {
    const [activeTab, setActiveTab] = useState('simulador');
    const [theme, setTheme] = useState(() => storageService.getTheme());
    const [rawHistory, _setHistory] = useState(() => {
        const initial = storageService.getTrainingHistory();
        return Array.isArray(initial) ? initial : [];
    });
    const history = Array.isArray(rawHistory) ? rawHistory : [];
    const setHistory = (val) => {
        _setHistory(prev => {
            const resolved = typeof val === 'function' ? val(prev) : val;
            return Array.isArray(resolved) ? resolved : (resolved ? [resolved] : []);
        });
    };

    useEffect(() => {
        storageService.setTheme(theme);
    }, [theme]);

    const handleAddHistory = (item) => {
        const updated = storageService.saveTrainingAttempt(item);
        setHistory(Array.isArray(updated) ? updated : (updated ? [updated] : []));
    };

    return (
        <div className={`min-h-screen font-sans antialiased ${theme === 'dark' ? 'bg-premium-dark text-slate-100 premium-redesign' : 'bg-slate-50 text-gray-800 pb-12'}`}>
            <Header activeTab={activeTab} setActiveTab={setActiveTab} theme={theme} setTheme={setTheme} />
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <UserBar />
                <ErrorBoundary
                    key={activeTab}
                    resetKey={activeTab}
                    fallbackTitle="Error al cargar la sección seleccionada"
                    fallbackMessage="Ocurrió un inconveniente al renderizar la sección. Sus datos de usuario y prácticas se encuentran a salvo."
                    onReset={() => setActiveTab('simulador')}
                >
                    {activeTab === 'simulador' && <Simulador />}
                    {activeTab === 'entrenamiento' && <Entrenamiento history={history} onAddHistory={handleAddHistory} theme={theme} />}
                    {activeTab === 'teoria' && (
                        <Suspense fallback={<TheoryLoadingFallback />}>
                            <PreparacionTeorica />
                        </Suspense>
                    )}
                </ErrorBoundary>
            </main>
        </div>
    );
}

// Despliegue forzado sin teclado holográfico
