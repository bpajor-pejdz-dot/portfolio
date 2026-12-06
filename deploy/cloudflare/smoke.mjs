import http from 'node:http';
import {Readable} from 'node:stream';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';

const {Miniflare}=await import(process.env.MINIFLARE_MAIN||'miniflare');
const dir=fileURLToPath(new URL('.',import.meta.url));
const config=JSON.parse(await readFile(new URL('wrangler.rehearsal.jsonc',import.meta.url),'utf8'));
assert.equal(config.workers_dev,false);
assert.equal(config.preview_urls,false);
assert(!config.routes&&!config.d1_databases,'Rehearsal must not bind real infrastructure');
const routes=config.assets.run_worker_first;
const mf=new Miniflare({host:'127.0.0.1',modules:true,scriptPath:dir+'dist/wrangler/worker.js',compatibilityDate:config.compatibility_date,
  assets:{directory:fileURLToPath(new URL(config.assets.directory,import.meta.url)),binding:'ASSETS',
    routerConfig:{has_user_worker:true,static_routing:{user_worker:routes}},assetConfig:{html_handling:'force-trailing-slash',not_found_handling:'404-page',has_static_routing:true}},
  d1Databases:{DB:'free-site-smoke'}
});
const server=http.createServer(async(req,res)=>{
  try{
    if(!/^localhost:\d+$/.test(req.headers.host)||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(404).end();return;}
    const r=await mf.dispatchFetch('http://'+req.headers.host+req.url,{redirect:'manual',method:req.method,headers:req.headers});
    res.writeHead(r.status,Object.fromEntries(r.headers));
    if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end();
  }catch{res.writeHead(502).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://localhost:'+server.address().port;
const get=path=>mf.dispatchFetch(base+path,{redirect:'manual'});
let browser;
try{
  const db=await mf.getD1Database('DB');
  for(const name of ['0001_publishing.sql','0002_owner_sessions.sql','0003_covers.sql','0004_cover_index.sql','0005_comments.sql','0006_inline_media.sql','0007_project_copy.sql','0008_new_projects.sql']){
    const sql=await readFile(new URL('migrations/'+name,import.meta.url),'utf8');
    await db.exec(sql.split(';').map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean).map(s=>s+';').join('\n'));
  }
  assert.equal((await get('/')).status,200);
  assert.equal((await get('/projects')).status,307);
  {const r=await get('/admin/');assert.equal(r.status,503,await r.text());}
  assert.equal((await get('/api/admin/posts')).status,503);
  assert.equal((await get('/api/ask')).status,404);
  assert.equal((await get('/blog/missing/')).status,404);
  assert.equal((await mf.dispatchFetch(base+'/blog/missing/comments',{method:'POST',headers:{Origin:base},body:new URLSearchParams({displayName:'Test',body:'Off by default'})})).status,404);
  assert.equal((await get('/blog')).status,308);
  assert.match(await (await get('/blog/')).text(),/No writing published yet/);
  assert.deepEqual(await (await get('/api/posts')).json(),[]);
  const time='2026-12-06T10:00:00.000Z';
  for(const [slug,status] of [['public-note','published'],['private-note','draft']]){
    await db.prepare('INSERT INTO posts (id,slug,title,excerpt,markdown,status,seo_title,seo_description,tags,created_at,updated_at,published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(slug,slug,status==='published'?'A <real> note':'Unpublished-cobalt-title',status==='published'?'Résumé':'Unpublished-lilac-summary','Zażółć gęślą. <script>alert(1)</script>\n\n![external image](https://example.invalid/leak.jpg)',status,'','','[]',time,time,status==='published'?time:null).run();
  }
  assert.equal((await get('/blog/private-note/')).status,404);
  assert.equal((await get('/api/posts/private-note')).status,404);
  const article=await get('/blog/public-note/');
  assert.equal(article.status,200);
  const html=await article.text();
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert(!html.includes('<script>'));
  assert(!html.includes('example.invalid/leak.jpg'));
  assert(!html.includes('Submit for moderation'),'Public commenting must be disabled by default');
  const sitemap=await (await get('/sitemap.xml')).text();
  assert.match(sitemap,/public-note/);
  assert.doesNotMatch(sitemap,/private-note/);
  const bundled=process.env.LOCAL_CHROMIUM_PACKAGE?(await import(process.env.LOCAL_CHROMIUM_PACKAGE)).default:null;
  browser=await chromium.launch(bundled?{executablePath:await bundled.executablePath(),args:bundled.args.filter(x=>x!=='--disable-web-security'),headless:true}:{headless:true});
  const context=await browser.newContext({baseURL:base,viewport:{width:390,height:844}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  await page.goto('/');
  await page.getByRole('button',{name:'Explore this work'}).click();
  await page.getByRole('link',{name:'Search the portfolio'}).click();
  await page.getByRole('searchbox').fill('pay');
  await expect(page.getByRole('link',{name:/Pay Management System/i})).toBeVisible();
  await page.getByRole('searchbox').fill('note');
  await expect(page.getByRole('link',{name:/A <real> note/i})).toBeVisible();
  for (const phrase of ['Unpublished-cobalt-title','Unpublished-lilac-summary']) {
    await page.getByRole('searchbox').fill(phrase);
    await expect(page.getByText('0 results',{exact:true})).toBeVisible();
  }
  const currentProjects=await (await get('/api/projects')).json();
  assert.equal(currentProjects.length,2);
  assert(currentProjects.some(row=>row.title==='Pay Management System'));
  assert.match(await (await get('/projects/')).text(),/Pay Management System/);
  await page.goto('/projects/');
  await expect(page.getByRole('link',{name:/Polish elections|PolElections|Polish parliamentary/i}).first()).toBeVisible();
  await expect(page.getByRole('link',{name:/Pay Management System/i}).first()).toBeVisible();
  await page.goto('/blog/public-note/');
  await expect(page.getByRole('heading',{name:'A <real> note'})).toBeVisible();
  assert.equal(await page.locator('head link[rel=stylesheet]').count(),1);
  await db.exec('DROP TABLE project_copy;');
  assert.equal((await get('/api/projects')).status,503);
  await page.goto('/projects/');
  await expect(page.getByRole('link',{name:/Pay Management System/i}).first()).toBeVisible();
  await db.exec('DROP TABLE posts;');
  assert.equal((await get('/blog/')).status,503);
  assert.equal((await get('/api/posts')).status,503);
  assert.equal((await get('/')).status,200);
  assert.equal((await get('/projects/')).status,200);
  assert.equal((await get('/contact/')).status,200);
  await page.goto('/search/');
  await page.getByRole('searchbox').fill('pay');
  await expect(page.getByRole('link',{name:/Pay Management System/i})).toBeVisible();
  console.log('PASS packaged assets, real mobile search, two projects, D1 writing/sitemap, draft privacy, escaped HTML, admin fail-closed, and static availability on D1 outage');
} finally {
  if(browser)await browser.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  await mf.dispose();
}
