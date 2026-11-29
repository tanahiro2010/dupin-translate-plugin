// A single keyed record lets updates replace settings without keeping old API keys.
const SETTINGS_RECORD_KEY = 'translate-settings';
const DEFAULT_SETTINGS = {
    apiKey: null,
    primaryLanguage: 'ja',
    secondaryLanguage: 'en',
};
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export async function readSettings(storage) {
    const { records } = await storage.list({ limit: 50 });
    const record = records.find((entry) => isRecord(entry.data) && entry.data.kind === SETTINGS_RECORD_KEY);
    if (!record || !isRecord(record.data)) {
        return { ...DEFAULT_SETTINGS };
    }
    const data = record.data;
    const primaryLanguage = data.primaryLanguage;
    const secondaryLanguage = data.secondaryLanguage;
    return {
        apiKey: typeof data.apiKey === 'string' ? data.apiKey : null,
        primaryLanguage: typeof primaryLanguage === 'string' ? primaryLanguage : DEFAULT_SETTINGS.primaryLanguage,
        secondaryLanguage: typeof secondaryLanguage === 'string' ? secondaryLanguage : DEFAULT_SETTINGS.secondaryLanguage,
    };
}
export async function writeSettings(storage, changes) {
    const next = {
        ...(await readSettings(storage)),
        ...changes,
        kind: SETTINGS_RECORD_KEY,
    };
    await storage.put(next, { key: SETTINGS_RECORD_KEY });
    return next;
}
export function settingsItems(settings) {
    const keyActions = [
        {
            title: settings.apiKey ? 'Change API key' : 'Set API key',
            push: { view: 'apiKey' },
        },
    ];
    if (settings.apiKey) {
        keyActions.push({
            title: 'Remove API key',
            run: 'removeApiKey',
            confirm: 'Remove the saved Gemini API key?',
        });
    }
    return [
        {
            title: 'Gemini API key',
            subtitle: settings.apiKey ? 'Registered' : 'Not registered',
            actions: keyActions,
        },
        {
            title: 'Default languages',
            subtitle: `${settings.primaryLanguage} ↔ ${settings.secondaryLanguage}`,
            actions: [{ title: 'Change languages', push: { view: 'languages' } }],
        },
        {
            title: 'About API key storage',
            subtitle: 'Dupin stores it encrypted. The key is sent to Google when you translate.',
        },
    ];
}
export function apiKeyForm() {
    return {
        type: 'form',
        title: 'Gemini API key',
        submit: 'saveApiKey',
        submitTitle: 'Save key',
        fields: [
            {
                type: 'text',
                id: 'apiKey',
                title: 'API key',
                placeholder: 'Paste your key from Google AI Studio',
                required: true,
            },
        ],
    };
}
export function languageForm(settings) {
    return {
        type: 'form',
        title: 'Default languages',
        submit: 'saveLanguages',
        submitTitle: 'Save languages',
        fields: [
            {
                type: 'text',
                id: 'primaryLanguage',
                title: 'Your language',
                placeholder: 'ja or Japanese',
                default: settings.primaryLanguage,
                required: true,
            },
            {
                type: 'text',
                id: 'secondaryLanguage',
                title: 'Other language',
                placeholder: 'en or English',
                default: settings.secondaryLanguage,
                required: true,
            },
        ],
    };
}
