import React, { useMemo } from 'react';

export const TrainingChar = React.memo(({ char, status }) => {
    let charClass = 'text-gray-400';
    if (status === 'error') {
        charClass = 'text-red-600 bg-red-100 font-semibold border-b border-red-400';
    } else if (status === 'correct') {
        charClass = 'text-green-600 bg-green-50';
    } else if (status === 'current') {
        charClass = 'text-white bg-blue-600 px-1 rounded motion-safe:animate-pulse';
    }

    return (
        <span className={`${charClass} transition-colors duration-100 px-0.5 mx-[1px] rounded`}>
            {char === ' ' ? '␣' : char}
        </span>
    );
});

TrainingChar.displayName = 'TrainingChar';

/**
 * Vista memoizada de caracteres de la lección en Entrenamiento.
 * Solo re-renderiza los caracteres cuyo estado cambia (el carácter completado y el cursor).
 */
const TrainingCharStream = React.memo(({ text, typedCount, charsWithErrors, fontSizeClass }) => {
    const chars = useMemo(() => (typeof text === 'string' ? text.split('') : []), [text]);

    return (
        <div
            className={`w-full p-6 bg-slate-50 rounded-xl border border-gray-150 font-mono ${fontSizeClass} tracking-wide leading-relaxed text-center mb-6 select-none focus:outline-none shadow-inner whitespace-pre-wrap break-all`}
        >
            {chars.map((char, index) => {
                let status = 'pending';
                if (index < typedCount) {
                    status = charsWithErrors && charsWithErrors[index] ? 'error' : 'correct';
                } else if (index === typedCount) {
                    status = 'current';
                }
                return <TrainingChar key={index} char={char} status={status} />;
            })}
        </div>
    );
});

TrainingCharStream.displayName = 'TrainingCharStream';

export default TrainingCharStream;
