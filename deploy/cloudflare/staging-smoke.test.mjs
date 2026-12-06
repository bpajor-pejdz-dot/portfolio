import assert from 'node:assert/strict';
import {test} from 'node:test';
import {approvedStagingOrigin,inspectStaging} from './staging-smoke.mjs';
const base='https://bpajor-portfolio-v2-staging.example-sandbox.workers.dev';
const manifest={records:[],paths:['/']};
const calls=[];
function transport({hasNoindex=true,posts=[]}={}){
  return async (url,options)=>{
    const u=new URL(url);
    assert.equal(u.origin,base);
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'manual');
    calls.push(u.pathname);
    const headers=hasNoindex?{'X-Robots-Tag':'noindex, nofollow'}:{};
    const unavailable={'/admin/':503,'/mcp':401,'/api/ask':404,'/blog/staging-smoke-missing/':404};
    if(u.pathname==='/content-manifest.json')return Response.json(manifest,{headers});
    if(u.pathname==='/api/posts')return Response.json(posts,{headers});
    if(u.pathname==='/api/projects')return Response.json([{title:'one'},{title:'two'}],{headers});
    const body=u.pathname==='/blog/'?'No writing published yet':u.pathname==='/sitemap.xml'?'<loc>https://bpajor.dev/projects/</loc>':'fixture';
    return new Response(body,{status:unavailable[u.pathname]??200,headers});
  };
}
test('only the dedicated HTTPS workers.dev origin is accepted',()=>{
  assert.equal(approvedStagingOrigin(base),base);
  for(const u of ['https://bpajor.dev','https://foo.workers.dev',base+'/x',base+'?x',base+':444',base.replace('https','http'),base.replace('example-sandbox','example.sandbox')]){
    assert.throws(()=>approvedStagingOrigin(u));
  }
});
test('checks public staging behavior with read-only requests',async()=>{
  const results=await inspectStaging(base,manifest,transport());
  assert.equal(calls.length,13);
  assert.equal(Object.keys(results).length,12);
  await assert.rejects(inspectStaging(base,{paths:['/different']},transport()),/manifest differs/);
  await assert.rejects(inspectStaging(base,manifest,transport({hasNoindex:false})),/noindex header/);
  await assert.rejects(inspectStaging(base,manifest,transport({posts:[{title:'unexpected'}]})),/not imported posts/);
});
