import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {stagingName} from './staging-config.mjs';

export function approvedStagingOrigin(value){
  const u=new URL(String(value));
  const parts=u.hostname.split('.');
  if(u.origin!==value||u.protocol!=='https:'||u.port||parts.length!==4||parts[0]!==stagingName||
     !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(parts[1])||parts[2]!=='workers'||parts[3]!=='dev'){
    throw new Error('Use the exact dedicated staging workers.dev origin shown in the sandbox dashboard.');
  }
  return u.origin;
}
const expectedPaths=['/','/projects/','/search/','/contact/','/blog/','/api/posts','/api/projects','/sitemap.xml',
  '/admin/','/mcp','/api/ask','/blog/staging-smoke-missing/'];
const noindex=response=>/\bnoindex\b/i.test(response.headers.get('x-robots-tag')??'');
const checkStatus=(r,s,path)=>assert.equal(r.status,s,path+' should return '+s);

export async function inspectStaging(origin, expectedManifest, transport=fetch){
  const base=approvedStagingOrigin(origin);
  const observe=async path=>{
    const start=performance.now();
    const res=await transport(base+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
    return {path,res,ms:Math.round(performance.now()-start)};
  };
  const manifest=await observe('/content-manifest.json');
  checkStatus(manifest.res,200,manifest.path);
  assert.deepEqual(await manifest.res.json(),expectedManifest,'The public manifest differs from the expected approved content.');
  const found={}; const timings={};
  // Sequential requests produce a small footprint and record network+server latency, not cold start or CPU.
  for(const path of expectedPaths){
    const row=await observe(path);
    found[path]=row.res;
    timings[path]=row.ms;
  }
  for(const path of ['/', '/projects/', '/search/', '/contact/', '/blog/', '/api/posts','/api/projects','/sitemap.xml']){
    checkStatus(found[path],200,path);
    assert(noindex(found[path]),path+' lacks an X-Robots-Tag noindex header.');
  }
  assert.match(await found['/blog/'].text(),/No writing published yet/);
  assert.deepEqual(await found['/api/posts'].json(),[],'Expected no publicly listed posts, not imported posts.');
  const projects=await found['/api/projects'].json();
  assert.equal(projects.length,2,'Expected two publicly listed baseline projects.');
  const sitemap=await found['/sitemap.xml'].text();
  assert.match(sitemap,/\/projects\//);
  assert.doesNotMatch(sitemap,/\/blog\/[^<]+/,'Expected no old articles in the sitemap.');
  checkStatus(found['/admin/'],503,'/admin/');
  checkStatus(found['/mcp'],401,'/mcp');
  checkStatus(found['/api/ask'],404,'/api/ask');
  checkStatus(found['/blog/staging-smoke-missing/'],404,'/blog/staging-smoke-missing/');
  assert(noindex(found['/blog/staging-smoke-missing/']),'Missing writing should also be noindex.');
  for(const response of Object.values(found))await response.body?.cancel().catch(()=>{});
  return timings;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length!==3)throw new Error('Usage: node staging-smoke.mjs <verified-sandbox-worker-origin>');
  const manifest=JSON.parse(await readFile(new URL('../../apps/static-site/out/content-manifest.json',import.meta.url),'utf8'));
  const timings=await inspectStaging(process.argv[2],manifest);
  console.log('PASS: expected public content, noindex, no published posts, genuine 404 and default-off admin/MCP/model. Observed HTTP latency (ms; not CPU or cold-start proof):',timings);
}
