'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const monitor = require('../site-error-monitor');

test('site error monitor redacts tokens and secrets', () => {
 const result = monitor.sanitize('Bot abcdefghijklmnopqrstuvwxyz123 token=private-value?key=secret-value');
 assert.doesNotMatch(result, /abcdefghijklmnopqrstuvwxyz123|private-value|secret-value/);
 assert.match(result, /REDACTED/);
});

test('site error monitor limits message size', () => {
 assert.equal(monitor.sanitize('x'.repeat(2000), 100).length, 100);
});
