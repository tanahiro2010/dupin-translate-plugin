// Keep query text comfortably within Dupin's 4 KiB action-data limit.
export const MAX_INPUT_LENGTH = 512;
export function parseQuery(query) {
    const input = query.trim();
    const explicitTarget = /^out:([^\s]+)(?:\s+([\s\S]*))?$/iu.exec(input);
    if (!explicitTarget) {
        return { text: input, targetLanguage: null, needsText: !input };
    }
    const targetLanguage = normalizeTarget(explicitTarget[1]);
    const text = (explicitTarget[2] ?? '').trim();
    return { text, targetLanguage, needsText: !text };
}
export function normalizeTarget(language) {
    if (/^(?:kr|ko)$/iu.test(language.trim())) {
        return 'Korean';
    }
    return language.trim();
}
export function translationQueryItem(query) {
    const parsed = parseQuery(query);
    if (parsed.needsText) {
        return {
            title: parsed.targetLanguage
                ? `Enter text to translate to ${parsed.targetLanguage}`
                : 'Type text to translate',
            subtitle: 'Choose Translate to run it',
        };
    }
    if (parsed.text.length > MAX_INPUT_LENGTH) {
        return {
            title: 'Text is too long',
            subtitle: `Keep the input under ${MAX_INPUT_LENGTH} characters.`,
        };
    }
    const preview = parsed.text.replace(/\s+/gu, ' ').slice(0, 72);
    return {
        title: `Translate: ${preview}`,
        subtitle: parsed.targetLanguage
            ? `Target: ${parsed.targetLanguage} · Press Enter to translate`
            : 'Uses your default language pair · Press Enter to translate',
        actions: [
            {
                title: 'Translate',
                run: 'translate',
                data: { text: parsed.text, targetLanguage: parsed.targetLanguage },
            },
        ],
    };
}
