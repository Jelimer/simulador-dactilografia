import React, { useEffect, useRef } from 'react';

const ReferenceWord = React.memo(({ word, isCurrent, isPast, activeRef }) => {
    return (
        <span
            ref={isCurrent ? activeRef : null}
            className={`inline-block mr-1.5 px-1 py-0.5 rounded transition-all duration-150 ${
                isCurrent
                    ? 'bg-blue-600 text-white font-bold shadow-sm ring-2 ring-blue-300 scale-105'
                    : isPast
                        ? 'text-gray-400 opacity-75'
                        : 'text-gray-800'
            }`}
        >
            {word}
        </span>
    );
});

ReferenceWord.displayName = 'ReferenceWord';

/**
 * Contenedor memoizado para las palabras de referencia del Simulador.
 * Evita re-renderizar las ~350+ palabras mientras currentWordIndex no cambie,
 * y respeta prefers-reduced-motion en scrollIntoView.
 */
const SimuladorReferenceText = React.memo(({ referenceWords, currentWordIndex }) => {
    const referenceContainerRef = useRef(null);
    const activeWordRef = useRef(null);

    useEffect(() => {
        if (activeWordRef.current && referenceContainerRef.current) {
            const container = referenceContainerRef.current;
            const activeEl = activeWordRef.current;
            const containerRect = container.getBoundingClientRect();
            const activeRect = activeEl.getBoundingClientRect();
            const relativeTop = activeRect.top - containerRect.top;
            if (relativeTop > container.clientHeight * 0.55 || relativeTop < 20) {
                const prefersReducedMotion =
                    typeof window !== 'undefined' &&
                    typeof window.matchMedia === 'function' &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                activeEl.scrollIntoView({
                    behavior: prefersReducedMotion ? 'auto' : 'smooth',
                    block: 'center'
                });
            }
        }
    }, [currentWordIndex]);

    return (
        <div
            ref={referenceContainerRef}
            className="mb-6 p-4 bg-[#f8fafc] border rounded text-justify font-serif text-gray-800 select-none text-base leading-relaxed max-h-48 overflow-y-auto relative motion-safe:scroll-smooth shadow-inner"
        >
            {referenceWords.map((word, idx) => (
                <ReferenceWord
                    key={idx}
                    word={word}
                    isCurrent={idx === currentWordIndex}
                    isPast={idx < currentWordIndex}
                    activeRef={activeWordRef}
                />
            ))}
        </div>
    );
});

SimuladorReferenceText.displayName = 'SimuladorReferenceText';

export default SimuladorReferenceText;
