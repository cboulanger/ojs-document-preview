/**
 * plugins/generic/documentPreview/js/renderers/pdf.js
 *
 * Distributed under the GNU GPL v3. For full terms see the file LICENSE.
 *
 * Renderer for PDF files, with the PDF.js viewer that comes with OJS's "PDF.js PDF
 * Viewer" plugin (plugins/generic/pdfJsViewer). This plugin ships no PDF code of its
 * own: the PHP side registers this renderer only if that plugin is installed, and
 * passes the URL of its viewer page (options.viewerUrl).
 *
 * The viewer loads the file itself, through the same download link (it only accepts
 * files from its own server). It is configured for the preview when it starts (the
 * viewer announces itself to the page that contains it with the event
 * "webviewerloaded"): the OJS user's language, links in the PDF open in a new tab,
 * no JavaScript in the PDF, no entries in the browser's history, and no stored
 * viewer preferences overriding these settings.
 *
 * The viewer's files have the same URLs in every PDF.js release. After an OJS update, a
 * browser may therefore combine files from its cache with new ones, and the viewer stays
 * empty ("The API version ... does not match the Viewer version ..."). So the URL of the
 * viewer page contains a version (options.viewerVersion), and the files that the page
 * loads under fixed URLs are revalidated before the viewer opens.
 */
(function () {
	'use strict';

	var api = window.documentPreview;
	if (!api) {
		return;
	}
	var LINK_TARGET_BLANK = 2;
	// Files that must be from the same release as the viewer page, relative to it
	var VIEWER_FILES = ['viewer.css', 'viewer.mjs', '../build/pdf.mjs', '../build/pdf.worker.mjs'];
	var options = {};
	var refreshed = null; // promise, once per page load

	/**
	 * Make the browser check its cached copies of the viewer's files with the server
	 * (which only sends those that have changed). Never fails: if a file can't be
	 * loaded, the viewer reports it.
	 */
	function refreshViewer(viewerUrl) {
		if (!refreshed) {
			var base = new URL(viewerUrl, document.baseURI);
			refreshed = Promise.all(VIEWER_FILES.map(function (file) {
				return fetch(new URL(file, base).href, {cache: 'no-cache', credentials: 'same-origin'}).then(function (response) {
					// Read to the end, so that the browser stores it
					return response.arrayBuffer();
				}).catch(function () {});
			}));
		}
		return refreshed;
	}

	api.register('pdf', {
		page: function (url, rendererOptions) {
			options = rendererOptions;
			return refreshViewer(rendererOptions.viewerUrl).then(function () {
				return rendererOptions.viewerUrl + '?v=' + encodeURIComponent(rendererOptions.viewerVersion || '') +
					'&file=' + encodeURIComponent(url);
			});
		}
	});

	document.addEventListener('webviewerloaded', function (e) {
		var source = e.detail && e.detail.source;
		var frame;
		try {
			frame = source && source.frameElement;
		} catch (error) {
			return;
		}
		// Only the viewers in the preview, not one that another plugin embeds
		if (!frame || !frame.classList.contains('documentPreview__frame') || !source.PDFViewerApplicationOptions) {
			return;
		}
		var viewerOptions = source.PDFViewerApplicationOptions;
		viewerOptions.set('disablePreferences', true);
		viewerOptions.set('externalLinkTarget', LINK_TARGET_BLANK);
		viewerOptions.set('enableScripting', false);
		viewerOptions.set('disableHistory', true);
		if (options.locale) {
			viewerOptions.set('localeProperties', {lang: options.locale});
		}
	});
})();
