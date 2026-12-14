// Load the browser-free modules into a sandbox, the way the manifest loads them.
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILES = ['util.js', 'zip.js', 'xlsx.js', 'columns.js', 'api.js', 'report.js', 'pdf-zip.js'];
module.exports = function load() {
  const ctx = vm.createContext({ TextEncoder, TextDecoder, Blob, atob, console, Date });
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
  return ctx.__umc;
};
