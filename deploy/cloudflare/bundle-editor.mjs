import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const root=fileURLToPath(new URL('../..',import.meta.url));
const out=join(root,'apps/static-site/out/portfolio-admin');
await mkdir(out,{recursive:true});
const result=await build({absWorkingDir:cwd,entryPoints:['rich-editor-entry.tsx'],entryNames:'editor-[hash]',outdir:out,
  bundle:true,platform:'browser',format:'esm',target:'es2022',jsx:'automatic',minify:true,metafile:true,
  define:{'process.env.NODE_ENV':'"production"'}});
const js=Object.keys(result.metafile.outputs).find(s=>s.endsWith('.js'));
const tailwind=spawnSync(join(root,'node_modules/.bin/tailwindcss'),['-c','rich-editor.tailwind.cjs','-i','rich-editor.css','--minify'],{cwd,encoding:'utf8'});
if(tailwind.status!==0)throw new Error('Editor stylesheet failed: '+tailwind.stderr);
const css=tailwind.stdout;
const cssName='editor-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
await writeFile(join(out,cssName),css);
const manifest={js:'/portfolio-admin/'+basename(js),css:'/portfolio-admin/'+cssName};
if((await readFile(join(out,basename(js)))).byteLength>1024*1024)throw new Error('Editor asset exceeds local 1 MiB budget.');
await mkdir(join(cwd,'dist'),{recursive:true});
await writeFile(join(cwd,'dist/rich-editor.mjs'),'export const richEditor='+JSON.stringify(manifest)+';\n');
