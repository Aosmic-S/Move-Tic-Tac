import fs from 'node:fs';
import path from 'node:path';

const rawServerUrl = (process.env.SERVER_URL || '').trim();
const publicDir = path.resolve(process.cwd(), 'public');
const targetPath = path.join(publicDir, 'runtime-config.js');

fs.mkdirSync(publicDir, { recursive: true });

const content = `// Generated at build time from SERVER_URL\nwindow.__MOVE_TIC_TAC_CONFIG__ = {\n  serverUrl: ${JSON.stringify(rawServerUrl)},\n};\n`;
fs.writeFileSync(targetPath, content, 'utf8');
console.log(
  `Wrote runtime-config.js (${rawServerUrl ? `serverUrl=${rawServerUrl}` : 'same-origin default'})`,
);
