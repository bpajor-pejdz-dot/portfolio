import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out=new URL('../../apps/static-site/out/',import.meta.url);
const html=await readFile(new URL('index.html',out),'utf8');
const css=[...html.matchAll(/<link rel="stylesheet" href="(\/_next\/static\/[^"]+\.css)"/g)].map(m=>m[1]);
if(!css.length || css.some(s=>!/^\/_next\/static\/[\w./-]+\.css$/.test(s)))throw new Error('Public stylesheet not found');
const manifest=JSON.parse(await readFile(new URL('content-manifest.json',out),'utf8'));
if(manifest.records.some(r=>r.article)||manifest.paths.some(p=>p.startsWith('/blog/')&&p!=='/blog/'))throw new Error('Existing articles are not part of this release.');
const projectDefaults=manifest.records.filter(r=>r.source).map(r=>({path:r.path,title:r.title,summary:r.text}));
if(projectDefaults.length!==2||projectDefaults.some(p=>!/^\/projects\/[a-z0-9-]+\/$/.test(p.path)))throw new Error('Expected the two approved projects.');
// The static asset router may serve files without invoking the Worker.
await writeFile(new URL('_headers',out),'/*\n  X-Robots-Tag: noindex, nofollow\n');
const dest=new URL('./dist/',import.meta.url);
await mkdir(dest,{recursive:true});
await writeFile(new URL('assets.mjs',dest),'export const css='+JSON.stringify(css)+';\nexport const publicPaths='+JSON.stringify(manifest.paths)+';\nexport const projectDefaults='+JSON.stringify(projectDefaults)+';\n');
