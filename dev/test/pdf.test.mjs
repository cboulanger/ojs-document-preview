// Tests for js/renderers/pdf.js (run: cd dev && npm test).
// The viewer's files have the same URLs in every PDF.js release, so after an OJS update
// a browser may combine cached files with new ones (issue #5).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../js/renderers/pdf.js', import.meta.url), 'utf8');
const VIEWER = 'https://example.org/ojs/plugins/generic/pdfJsViewer/pdf.js/web/viewer.html';
const FILE = 'https://example.org/index.php/j/download-file?submissionFileId=1&stageId=1';

function load(fetch) {
	let renderer;
	const window = {fetch, documentPreview: {register: (id, r) => { renderer = r; }}};
	const document = {baseURI: 'https://example.org/index.php/j/', addEventListener() {}};
	vm.runInNewContext(source, {window, document, fetch, URL, Promise});
	return renderer;
}

test('the viewer page has the version of the installed viewer in its URL', async () => {
	const renderer = load(async () => ({arrayBuffer: async () => null}));
	const url = new URL(await renderer.page(FILE, {viewerUrl: VIEWER, viewerVersion: '123'}));
	assert.equal(url.origin + url.pathname, VIEWER);
	assert.equal(url.searchParams.get('v'), '123');
	assert.equal(url.searchParams.get('file'), FILE);
});

test('the viewer opens after its files were revalidated, once per page load', async () => {
	const requests = [];
	let loaded = 0;
	const renderer = load(async (url, init) => {
		requests.push([String(url), init.cache]);
		return {arrayBuffer: async () => { await new Promise((ok) => setTimeout(ok, 5)); loaded++; }};
	});
	await renderer.page(FILE, {viewerUrl: VIEWER, viewerVersion: '1'});
	assert.equal(loaded, 4);
	const base = 'https://example.org/ojs/plugins/generic/pdfJsViewer/pdf.js/';
	assert.deepEqual(requests.sort(), [
		[base + 'build/pdf.mjs', 'no-cache'],
		[base + 'build/pdf.worker.mjs', 'no-cache'],
		[base + 'web/viewer.css', 'no-cache'],
		[base + 'web/viewer.mjs', 'no-cache']
	]);
	await renderer.page(FILE, {viewerUrl: VIEWER, viewerVersion: '1'});
	assert.equal(requests.length, 4);
});

test('the viewer opens even if revalidating fails', async () => {
	const renderer = load(async () => { throw new TypeError('network'); });
	assert.match(await renderer.page(FILE, {viewerUrl: VIEWER, viewerVersion: '1'}), /viewer\.html\?/);
});
