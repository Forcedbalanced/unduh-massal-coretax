// Chrome refuses a content script that is not "UTF-8" by its own check, which also rejects
// noncharacters (U+FFFE, U+FFFF, U+FDD0..FDEF). Write such characters as \u escapes in source.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('every content script is UTF-8 Chrome will load', () => {
  for (const f of manifest.content_scripts.flatMap(c => c.js)) {
    const buf = fs.readFileSync(path.join(root, f));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buf); // throws on invalid UTF-8
    assert.doesNotMatch(text, /[￾￿﷐-﷯]|[\uD800-\uDFFF]/, f + ' holds a noncharacter or lone surrogate');
  }
});
