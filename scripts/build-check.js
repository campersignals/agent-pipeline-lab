// "Build" für ein dependency-armes Node-Projekt: Syntax-Check aller Quelldateien
// und Smoke-Test, dass die App sich instanziieren lässt. Bricht mit Exit-Code != 0 ab.
const { execFileSync } = require('child_process');
const { readdirSync } = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'src');
const files = readdirSync(srcDir).filter((f) => f.endsWith('.js'));

for (const file of files) {
  execFileSync(process.execPath, ['--check', path.join(srcDir, file)], { stdio: 'inherit' });
  console.log(`syntax ok: src/${file}`);
}

const { createApp } = require('../src/app');
const app = createApp();
if (typeof app.listen !== 'function') {
  console.error('smoke test failed: createApp() did not return an Express app');
  process.exit(1);
}
console.log('smoke test ok: createApp() returns an Express app');
