/**
 * Utilidades puras de métricas de tipeo en tiempo real.
 */

const isWhitespaceCode = (code, ch) => {
    if (code === 32 || (code >= 9 && code <= 13)) return true;
    if (code >= 128) return /\s/.test(ch);
    return false;
};

/**
 * Calcula el índice de la palabra activa y la cantidad de palabras ingresadas
 * en una única pasada O(N), sin crear arrays intermedios con split(/\s+/).
 *
 * Equivalencia estricta:
 * - enteredWordsCount === typedText.trim().split(/\s+/).filter(Boolean).length
 * - currentWordIndex === 0 si enteredWordsCount === 0;
 *   enteredWordsCount si termina en /\s$/;
 *   Math.max(0, enteredWordsCount - 1) en caso contrario.
 *
 * @param {string} typedText
 * @returns {{ currentWordIndex: number, enteredWordsCount: number }}
 */
export function getWordCursorState(typedText) {
    if (!typedText || typeof typedText !== 'string') {
        return { currentWordIndex: 0, enteredWordsCount: 0 };
    }

    const len = typedText.length;
    if (len === 0) {
        return { currentWordIndex: 0, enteredWordsCount: 0 };
    }

    let enteredWordsCount = 0;
    let inWord = false;
    let lastIsSpace = false;

    for (let i = 0; i < len; i++) {
        const ch = typedText[i];
        const code = typedText.charCodeAt(i);
        if (isWhitespaceCode(code, ch)) {
            inWord = false;
            lastIsSpace = true;
        } else {
            if (!inWord) {
                enteredWordsCount++;
                inWord = true;
            }
            lastIsSpace = false;
        }
    }

    if (enteredWordsCount === 0) {
        return { currentWordIndex: 0, enteredWordsCount: 0 };
    }

    const currentWordIndex = lastIsSpace
        ? enteredWordsCount
        : Math.max(0, enteredWordsCount - 1);

    return { currentWordIndex, enteredWordsCount };
}

export default { getWordCursorState };
