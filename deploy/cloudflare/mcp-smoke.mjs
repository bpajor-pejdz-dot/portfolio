import http from 'node:http';
import {Readable} from 'node:stream';
import {randomBytes,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {dirname} from 'node:path';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';

const dir=new URL('.',import.meta.url);
const cfg=JSON.parse(await readFile(new URL('wrangler.rehearsal.jsonc',dir),'utf8'));
assert(cfg.assets.run_worker_first.includes('/mcp'));
assert(!cfg.vars?.MCP_ORIGIN&&!cfg.vars?.MCP_READ_KEY_SHA256);
const host='https://portfolio-mcp.test';
const key=randomBytes(32).toString('hex');
const owner=randomBytes(32).toString('hex');
const sha=value=>createHash('sha256').update(value).digest('hex');
const bundle=process.env.MCP_SMOKE_BUNDLE||fileURLToPath(new URL('dist/wrangler/worker.js',dir));
const options={host:'127.0.0.1',modules:true,scriptPath:bundle,modulesRoot:dirname(bundle),
  compatibilityDate:cfg.compatibility_date,d1Databases:{DB:'mcp-local-smoke'}};
const mf=new Miniflare({...options,bindings:{MCP_ORIGIN:host,MCP_READ_KEY_SHA256:sha(key),OWNER_KEY_SHA256:sha(owner)}});
const version='2025-11-25';
const stdHeaders={Authorization:'Bearer '+key,Accept:'application/json, text/event-stream','Content-Type':'application/json','MCP-Protocol-Version':version};
const fetch=(path,init={},base=host)=>mf.dispatchFetch(base+path,{redirect:'manual',...init});
const rpc=(method,params={},id=1,overrides={})=>fetch('/mcp',{method:'POST',headers:{...stdHeaders,...overrides},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
const call=(name,args)=>rpc('tools/call',{name,arguments:args});
const result=async request=>{
  const response=await request;
  assert.equal(response.status,200);
  const payload=await response.json();
  assert.equal(payload.jsonrpc,'2.0');assert.equal(payload.id,1);
  assert(!payload.error,JSON.stringify(payload.error));
  return payload.result;
};
try{
  const db=await mf.getD1Database('DB');
  const migrations=new URL('migrations/',dir);
  for(const name of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()){
    const sql=await readFile(new URL(name,migrations),'utf8');
    await db.exec(sql.split(';').map(part=>part.trim().replace(/\s+/g,' ')).filter(Boolean).map(part=>part+';').join('\n'));
  }
  for(const [status,title] of [['published','Visible Test Headline'],['draft','Hidden Test Headline'],['archived','Retired Test Headline']]){
    await db.prepare('INSERT INTO posts (id,slug,title,excerpt,markdown,status,seo_title,seo_description,tags,created_at,updated_at,published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),status+'-sample',title,title+' excerpt',title+' body',status,'','','["mcp"]','2026-01-01','2026-01-01',status==='draft'?null:'2026-01-01').run();
  }
  const projects=await db.prepare("INSERT INTO project_copy (path,title,summary) VALUES ('/projects/pay-management-system/','MCP project override','A published project summary.');").run();
  assert.equal(projects.meta.changes,1);
  for(const [status,title] of [['published','Visible Test Project'],['draft','Hidden Test Project'],['archived','Retired Test Project']]){
    await db.prepare('INSERT INTO new_projects (slug,title,summary,source_url,status,revision,updated_at) VALUES (?,?,?,?,?,?,?)')
      .bind(status+'-project',title,title+' summary','https://example.test/source',status,crypto.randomUUID(),'2026-01-01').run();
  }
  const enabled=await fetch('/mcp',{headers:stdHeaders});
  assert.equal(enabled.status,405);
  assert.equal((await fetch('/mcp')).status,401);
  assert.equal((await fetch('/mcp',{headers:{...stdHeaders,Authorization:'Bearer '+owner}})).status,401);
  assert.equal((await fetch('/mcp',{headers:stdHeaders},'https://other.invalid')).status,401);
  assert.equal((await rpc('ping',{},1,{Origin:'https://other.invalid'})).status,403);
  assert.equal((await rpc('ping',{},1,{'MCP-Protocol-Version':'bad'})).status,400);
  const initialized=await result(rpc('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'loopback',version:'1'}},1,{Origin:host}));
  assert.equal(initialized.protocolVersion,version);
  assert.equal((await fetch('/mcp',{method:'POST',headers:stdHeaders,body:'{"jsonrpc":"2.0","method":"notifications/initialized"}'})).status,202);
  assert.equal((await rpc('ping')).headers.get('cache-control'),'no-store, private');
  const names=(await result(rpc('tools/list'))).tools.map(row=>row.name);
  assert.deepEqual(names,['get_profile','list_projects','get_project','list_blog_posts','get_blog_post','search_content','get_site_context']);
  assert.match((await result(call('get_profile',{}))).structuredContent.fullName,/Pajor/);
  assert.equal((await result(call('get_project',{slug:'pay-management-system'}))).structuredContent.title,'MCP project override');
  const managed=(await result(call('get_project',{slug:'published-project'}))).structuredContent;
  assert.equal(managed.url,'https://bpajor.dev/work/published-project/');
  assert.equal(managed.sourceUrl,'https://example.test/source');
  for(const status of ['draft','archived'])
    assert.equal((await result(call('get_project',{slug:status+'-project'}))).isError,true);
  const publishedProjects=(await result(call('list_projects',{}))).structuredContent.projects;
  assert.deepEqual(publishedProjects.filter(row=>row.url.includes('/work/')).map(row=>row.title),['Visible Test Project']);
  const published=(await result(call('list_blog_posts',{}))).structuredContent.posts;
  assert.deepEqual(published.map(row=>row.title),['Visible Test Headline']);
  assert.equal((await result(call('get_blog_post',{slug:'published-sample'}))).structuredContent.contentMarkdown,'Visible Test Headline body');
  for(const status of ['draft','archived']){
    const denied=await result(call('get_blog_post',{slug:status+'-sample'}));
    assert.equal(denied.isError,true);
    assert.doesNotMatch(JSON.stringify(denied),/Hidden|Retired/);
  }
  const search=(await result(call('search_content',{query:'test headline'}))).structuredContent.results;
  assert.deepEqual(search.map(row=>row.title),['Visible Test Headline']);
  assert.deepEqual((await result(call('get_site_context',{}))).structuredContent.latestPosts.map(row=>row.slug),['published-sample']);
  assert.equal((await (await call('create_draft_post',{title:'Never added'})).json()).error.code,-32602);
  assert.equal((await (await call('search_content',{query:'example',limit:21})).json()).error.code,-32602);
  assert.equal((await fetch('/mcp',{method:'POST',headers:stdHeaders,body:' '.repeat(8193)})).status,413);
  if(process.env.MCP_SMOKE_GO_CLIENT){
    const server=http.createServer(async(req,res)=>{
      if(req.url!=='/mcp'){res.writeHead(404).end();return;}
      try{
        const forwarded=new Headers(req.headers);
        for(const name of ['host','connection','transfer-encoding'])forwarded.delete(name);
        const response=await fetch('/mcp',{method:req.method,headers:forwarded,
          ...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
        res.writeHead(response.status,Object.fromEntries(response.headers));
        if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
      }catch{res.writeHead(502).end();}
    });
    try{
      await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
      const client=spawn(process.env.MCP_SMOKE_GO_CLIENT,[],{stdio:'inherit',env:{
        PATH:process.env.PATH,MCP_SMOKE_BASE_URL:'http://127.0.0.1:'+server.address().port,MCP_SMOKE_READ_TOKEN:key
      }});
      const code=await new Promise((resolve,reject)=>client.once('exit',resolve).once('error',reject));
      assert.equal(code,0);
    }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  }
  await mf.setOptions({...options,bindings:{MCP_ORIGIN:host}});
  assert.equal((await fetch('/mcp',{headers:stdHeaders})).status,401);
  console.log('Cloudflare MCP transport, authorization, read-only tools and publication boundary passed.');
}finally{
  await mf.dispose();
}
