import { translateWithGemini } from './gemini.js';
import { MAX_INPUT_LENGTH, parseQuery, translationQueryItem } from './query.js';
import { apiKeyForm, languageForm, readSettings, settingsItems, writeSettings, } from './settings.js';
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function settingsErrorMessage(error) {
    if (isRecord(error) && error.code === 'needs-consent') {
        return 'Allow Translate to use its storage in the Dupin permission prompt, then try again.';
    }
    if (isRecord(error) && error.code === 'disabled') {
        return 'Turn on Translate in Settings → Extensions, then try again.';
    }
    return 'Could not read Translate settings. Check the extension permissions and try again.';
}
function readString(value) {
    return typeof value === 'string' ? value : '';
}
export function createTranslateExtension({ http, storage }) {
    const search = (query) => {
        const input = query.trim();
        if (!input) {
            return [];
        }
        if (/^_setting$/iu.test(input)) {
            return [
                {
                    title: 'Translate settings',
                    subtitle: 'Configure API key and languages',
                    actions: [{ title: 'Open settings', push: { view: 'settings' } }],
                },
            ];
        }
        return [translationQueryItem(input)];
    };
    const actions = {
        async translate(data) {
            let settings;
            try {
                settings = await readSettings(storage);
            }
            catch (error) {
                return { type: 'toast', text: settingsErrorMessage(error) };
            }
            const values = isRecord(data) ? data : {};
            const text = readString(values.text);
            const targetLanguage = typeof values.targetLanguage === 'string' ? values.targetLanguage : null;
            if (!settings.apiKey) {
                return {
                    type: 'push',
                    view: 'apiKey',
                    toast: 'Add a Gemini API key to translate.',
                };
            }
            if (!text.trim()) {
                return { type: 'toast', text: 'Enter text to translate.' };
            }
            if (text.length > MAX_INPUT_LENGTH) {
                return {
                    type: 'toast',
                    text: `Keep the input under ${MAX_INPUT_LENGTH} characters.`,
                };
            }
            const result = await translateWithGemini(http, settings.apiKey, text, targetLanguage, settings);
            if (!result.ok) {
                return { type: 'toast', text: result.message };
            }
            return { type: 'push', view: 'result', state: { translation: result.text } };
        },
        async saveApiKey(data) {
            const values = isRecord(data) ? data : {};
            const apiKey = readString(values.apiKey).trim();
            if (!apiKey) {
                return { type: 'fieldErrors', errors: { apiKey: 'Enter a Gemini API key.' } };
            }
            if (apiKey.length > 1024) {
                return { type: 'fieldErrors', errors: { apiKey: 'The API key is too long.' } };
            }
            await writeSettings(storage, { apiKey });
            return { type: 'pop', toast: 'Gemini API key saved.' };
        },
        async saveLanguages(data) {
            const values = isRecord(data) ? data : {};
            const primaryLanguage = readString(values.primaryLanguage).trim();
            const secondaryLanguage = readString(values.secondaryLanguage).trim();
            const errors = {};
            if (!primaryLanguage) {
                errors.primaryLanguage = 'Enter a language name or code.';
            }
            if (!secondaryLanguage) {
                errors.secondaryLanguage = 'Enter a language name or code.';
            }
            if (primaryLanguage.length > 100) {
                errors.primaryLanguage = 'Keep the language under 100 characters.';
            }
            if (secondaryLanguage.length > 100) {
                errors.secondaryLanguage = 'Keep the language under 100 characters.';
            }
            if (primaryLanguage &&
                secondaryLanguage &&
                primaryLanguage.toLowerCase() === secondaryLanguage.toLowerCase()) {
                errors.secondaryLanguage = 'Choose a different language.';
            }
            if (Object.keys(errors).length) {
                return { type: 'fieldErrors', errors };
            }
            await writeSettings(storage, { primaryLanguage, secondaryLanguage });
            return { type: 'pop', toast: 'Default languages saved.' };
        },
        async removeApiKey() {
            await writeSettings(storage, { apiKey: null });
            return { type: 'refresh', toast: 'Gemini API key removed.' };
        },
    };
    const views = {
        async settings() {
            return settingsItems(await readSettings(storage));
        },
        apiKey() {
            return apiKeyForm();
        },
        async languages() {
            return languageForm(await readSettings(storage));
        },
        result(context) {
            const state = isRecord(context.state) ? context.state : {};
            const translation = readString(state.translation);
            return {
                type: 'detail',
                title: 'Translation',
                markdown: translation,
                actions: translation ? [{ title: 'Copy translation', copy: translation }] : [],
            };
        },
    };
    return { search, actions, views };
}
