import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Called ONLY by the v2 workflow. The original capacitor-www/offline.html stays unchanged in source.
const output = process.argv[2];
if (!output) throw new Error('Provide the v2-only output path');
const build = await Bun.build({ entrypoints: ['scripts/android-v2/offline-entry.ts'], target: 'browser', minify: true });
if (!build.success) throw new Error(build.logs.join('\n'));
const script = await build.outputs[0].text();
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TelaHUB — Exibição salva</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#040c0b;color:#e6fff7;font-family:system-ui}#stage{position:absolute;left:50%;top:50%;width:100vw;height:100vh;transform:translate(-50%,-50%)}#message{position:absolute;top:45%;width:100%;text-align:center;font-size:24px}</style></head><body><p id="message">TelaHUB — aguardando conteúdo salvo</p><main id="stage" aria-label="Anúncios salvos"></main><script>${script.replaceAll('</script', '<\\/script')}</script></body></html>`);