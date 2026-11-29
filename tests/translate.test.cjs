const assert = require('node:assert/strict');
const test = require('node:test');
const { createTranslateExtension } = require('../dist/extension.js');
const { normalizeTarget, parseQuery } = require('../dist/query.js');

function createStorage(initial = null) {
	let data = initial;
	return {
		async list() {
			return {
				records: data
					? [{ id: 'settings-id', createdAt: '2026-01-01T00:00:00Z', data, blobs: [] }]
					: [],
			};
		},
		async put(next) {
			data = structuredClone(next);
			return { id: 'settings-id', createdAt: '2026-01-01T00:00:00Z', data, blobs: [] };
		},
		get snapshot() {
			return structuredClone(data);
		},
	};
}

function createResponse(status, payload, truncated = false) {
	return {
		ok: status >= 200 && status < 300,
		status,
		truncated,
		async json() {
			return payload;
		},
		async text() {
			return JSON.stringify(payload);
		},
	};
}

function createExtension({ settings, fetch } = {}) {
	const storage = createStorage(settings);
	const requests = [];
	const http = {
		async fetch(url, init) {
			requests.push({ url, init });
			if (fetch) {
				return fetch(url, init);
			}
			return createResponse(200, {
				candidates: [{ content: { parts: [{ text: 'translated text' }] } }],
			});
		},
	};
	return { extension: createTranslateExtension({ http, storage }), requests, storage };
}

test('parses default and explicit target language queries', () => {
	assert.deepEqual(parseQuery(' hello '), {
		text: 'hello',
		targetLanguage: null,
		needsText: false,
	});
	assert.deepEqual(parseQuery('out:kr こんにちは'), {
		text: 'こんにちは',
		targetLanguage: 'Korean',
		needsText: false,
	});
	assert.deepEqual(parseQuery('out:fr'), {
		text: '',
		targetLanguage: 'fr',
		needsText: true,
	});
	assert.equal(normalizeTarget('ko'), 'Korean');
});

test('search offers translation and settings actions without making a request', () => {
	const { extension, requests } = createExtension();
	const translation = extension.search('hello');
	assert.equal(translation[0].actions[0].title, 'Translate');
	assert.deepEqual(translation[0].actions[0].data, {
		text: 'hello',
		targetLanguage: null,
	});
	assert.equal(extension.search('_setting')[0].actions[0].push.view, 'settings');
	assert.deepEqual(requests, []);
});


test('stores and removes the API key without exposing it', async () => {
	const { extension, storage } = createExtension();
	const key = 'test-secret-api-key';
	await extension.actions.saveApiKey({ apiKey: ` ${key} ` }, {});
	await extension.actions.saveLanguages(
		{ primaryLanguage: 'ja', secondaryLanguage: 'en' },
		{},
	);
	assert.equal(storage.snapshot.apiKey, key);
	assert.equal(storage.snapshot.secondaryLanguage, 'en');

	const settingsView = await extension.views.settings({
		query: '',
		state: null,
		preferences: {},
	});
	assert.match(JSON.stringify(settingsView), /Registered/u);
	assert.equal(JSON.stringify(settingsView).includes(key), false);

	await extension.actions.removeApiKey(null, {});
	assert.equal(storage.snapshot.apiKey, null);
	assert.equal(storage.snapshot.primaryLanguage, 'ja');
});

test('rejects identical default languages', async () => {
	const { extension, storage } = createExtension();
	const effect = await extension.actions.saveLanguages(
		{ primaryLanguage: 'ja', secondaryLanguage: 'JA' },
		{},
	);
	assert.deepEqual(effect, {
		type: 'fieldErrors',
		errors: { secondaryLanguage: 'Choose a different language.' },
	});
	assert.equal(storage.snapshot, null);
});

test('does not prefill the API key in its text form', () => {
	const { extension } = createExtension({
		settings: {
			kind: 'translate-settings',
			apiKey: 'test-secret-api-key',
			primaryLanguage: 'ja',
			secondaryLanguage: 'en',
		},
	});
	const form = extension.views.apiKey();
	assert.equal(form.fields[0].default, undefined);
	assert.equal(form.fields[0].type, 'text');
});

test('calls Gemini after activation and shows a copyable result', async () => {
	const { extension, requests, storage } = createExtension({
		settings: {
			kind: 'translate-settings',
			apiKey: 'test-secret-api-key',
			primaryLanguage: 'ja',
			secondaryLanguage: 'en',
		},
	});
	const effect = await extension.actions.translate(
		{ text: 'こんにちは', targetLanguage: null },
		{},
	);
	assert.equal(requests.length, 1);
	assert.equal(
		requests[0].url,
		'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
	);
	assert.equal(requests[0].init.method, 'POST');
	assert.equal(requests[0].init.headers['x-goog-api-key'], 'test-secret-api-key');
	const requestBody = JSON.parse(requests[0].init.body);
	assert.match(requestBody.systemInstruction.parts[0].text, /otherwise, translate into ja/iu);
	assert.equal(requestBody.contents[0].parts[0].text, 'こんにちは');
	assert.deepEqual(effect, {
		type: 'push',
		view: 'result',
		state: { translation: 'translated text' },
	});
	const result = extension.views.result({ query: '', state: effect.state, preferences: {} });
	assert.equal(result.markdown, 'translated text');
	assert.deepEqual(result.actions[0], { title: 'Copy translation', copy: 'translated text' });
	assert.equal(storage.snapshot.apiKey, 'test-secret-api-key');
});

test('uses the explicit output language in the Gemini prompt', async () => {
	const { extension, requests } = createExtension({
		settings: {
			kind: 'translate-settings',
			apiKey: 'test-key',
			primaryLanguage: 'ja',
			secondaryLanguage: 'en',
		},
	});
	await extension.actions.translate({ text: 'こんにちは', targetLanguage: 'Korean' }, {});
	const systemInstruction = JSON.parse(requests[0].init.body).systemInstruction.parts[0].text;
	assert.match(systemInstruction, /Translate into Korean/u);
});

test('opens API-key settings instead of contacting Gemini when no key is stored', async () => {
	const { extension, requests } = createExtension();
	const effect = await extension.actions.translate({ text: 'hello', targetLanguage: null }, {});
	assert.equal(effect.type, 'push');
	assert.equal(effect.view, 'apiKey');
	assert.equal(requests.length, 0);
});

test('reports Gemini HTTP, network, and response failures safely', async (t) => {
	const cases = [
		{
			name: 'invalid key',
			response: createResponse(401, {}),
			includes: 'HTTP 401',
		},
		{
			name: 'access denied',
			response: createResponse(403, {
				error: {
					status: 'PERMISSION_DENIED',
					details: [{ reason: 'API_KEY_SERVICE_BLOCKED' }],
				},
			}),
			includes: 'HTTP 403',
			reason: 'API_KEY_SERVICE_BLOCKED',
		},
		{ name: 'rate limit', response: createResponse(429, {}), includes: 'rate limit' },
		{ name: 'server error', response: createResponse(503, {}), includes: 'temporarily' },
		{ name: 'malformed response', response: createResponse(200, {}), includes: 'translation' },
		{ name: 'truncated response', response: createResponse(200, {}, true), includes: 'too large' },
	];
	for (const entry of cases) {
		await t.test(entry.name, async () => {
			const { extension } = createExtension({
				settings: {
					kind: 'translate-settings',
					apiKey: 'test-secret-api-key',
					primaryLanguage: 'ja',
					secondaryLanguage: 'en',
				},
				fetch: async () => entry.response,
			});
			const effect = await extension.actions.translate({ text: 'hello', targetLanguage: null }, {});
			assert.equal(effect.type, 'toast');
			assert.match(effect.text, new RegExp(entry.includes, 'u'));
			if (entry.reason) {
				assert.match(effect.text, new RegExp(entry.reason, 'u'));
			}
			assert.equal(effect.text.includes('test-secret-api-key'), false);
		});
	}

	await t.test('network error', async () => {
		const { extension } = createExtension({
			settings: {
				kind: 'translate-settings',
				apiKey: 'test-secret-api-key',
				primaryLanguage: 'ja',
				secondaryLanguage: 'en',
			},
			fetch: async () => {
				throw new Error('network');
			},
		});
		const effect = await extension.actions.translate(
			{ text: 'hello', targetLanguage: null },
			{},
		);
		assert.equal(effect.type, 'toast');
		assert.match(effect.text, /network/u);
	});
});
