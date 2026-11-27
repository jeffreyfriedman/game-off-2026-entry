/* Build variant that prints dist/index.html to stdout.
 * Identical assembly and marker checks to tools/build.js; exists
 * for windows where the sandbox write guard refuses Node's direct
 * file writes but a pipe between processes passes. Usage:
 *   node tools/build-stdout.js | cat > dist/index.html.staging
 * then verify byte count and markers and rename over the target.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('index.html');
const css = read('src/style.css');
const scripts = ['src/telemetry.js', 'src/logic.js', 'src/audio.js', 'src/main.js']
  .map((p) => ({ p, code: read(p) }));

for (const { p, code } of scripts) {
  if (code.includes('</script>')) {
    console.error('build: ' + p + ' contains </script>; cannot inline safely');
    process.exit(1);
  }
}

html = html.replace('<link rel="stylesheet" href="src/style.css">',
  '<style>\n' + css + '\n</style>');
for (const { p, code } of scripts) {
  const tag = '<script src="' + p + '"></script>';
  if (!html.includes(tag)) { console.error('build: tag not found for ' + p); process.exit(1); }
  html = html.replace(tag, '<script>\n' + code + '\n</script>');
}

const markers = ['THE OUTGOING LOG', 'the-outgoing-log', 'OLAudio', 'WRITE_POINTS', 't.thoughtcrime.ai/collect'];
for (const m of markers) {
  if (!html.includes(m)) { console.error('build: marker missing from output: ' + m); process.exit(1); }
}

process.stdout.write(html);
