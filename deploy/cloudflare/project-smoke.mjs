import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Miniflare} from 'miniflare';
import {addedProjects,manageProjects,projectDetail,publishedProjects} from './projects.mjs';

const base='https://portfolio-projects.invalid';
const newPath='/admin/projects/new';
const entry='/admin/projects/entries/smoke-project';
const publicPath='/work/smoke-project/';
const mf=new Miniflare({modules:true,script:'export default { fetch(){return new Response(null)} }',
  d1Databases:{DB:'project-panel-smoke'}});
try{
  const DB=await mf.getD1Database('DB');
  for(const name of ['0007_project_copy.sql','0008_new_projects.sql']){
    const sql=await readFile(new URL('migrations/'+name,import.meta.url),'utf8');
    await DB.exec(sql.split(';').map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean).map(s=>s+';').join('\n'));
  }
  const view=(title,body,status)=>new Response(title+'\n'+body,{status});
  // The actual Worker checks authorized origin and owner session before dispatch; only exercise the handler here.
  const owner=(path,body)=>manageProjects(new Request(base+path,body?{method:'POST',body:new URLSearchParams(body)}:{}),{DB},view);
  const fields={slug:'smoke-project',title:'Smoke <project>',summary:'Project summary',source:'https://example.invalid'};
  const saved=await owner(newPath,{...fields,action:'draft'});
  assert.equal(saved.status,303);
  assert.equal(saved.headers.get('Location'),entry);
  assert.equal(await projectDetail(DB,publicPath),null);
  assert.deepEqual(await addedProjects(DB),[]);
  assert.equal((await publishedProjects(DB)).length,2);
  assert.match(await (await owner('/admin/projects/')).text(),/Smoke &lt;project&gt;/);
  const row=async()=>DB.prepare('SELECT revision,status FROM new_projects WHERE slug=?').bind(fields.slug).first();
  const draft=await row();
  const invalid=await owner(entry,{...fields,title:'Keep unsaved copy',source:'javascript:bad',revision:draft.revision,action:'published'});
  assert.equal(invalid.status,400);
  assert.match(await invalid.text(),/Keep unsaved copy/);
  const wrongSlug=await owner(entry,{...fields,slug:'changed-slug',revision:draft.revision,action:'published'});
  assert.equal(wrongSlug.status,400);
  const baselineSlug=(await publishedProjects(DB))[0].path.split('/')[2];
  assert.equal((await owner(newPath,{...fields,slug:baselineSlug,action:'draft'})).status,400);
  assert.equal((await owner(newPath,{...fields,action:'draft'})).status,409);
  assert.equal((await owner(entry,{...fields,revision:draft.revision,action:'published'})).status,303);
  assert.equal(await projectDetail(DB,'/work/not-found/'),null);
  assert.deepEqual(await projectDetail(DB,publicPath),{
    path:publicPath,title:fields.title,summary:fields.summary,source:'https://example.invalid/',managed:true
  });
  assert.equal((await publishedProjects(DB)).length,3);
  assert.equal((await projectDetail(DB,publicPath.slice(0,-1))).path,publicPath);
  const stale=await owner(entry,{...fields,title:'Stale title',revision:draft.revision,action:'draft'});
  assert.equal(stale.status,409);
  const staleForm=await stale.text();
  assert.match(staleForm,/Stale title/);
  assert.doesNotMatch(staleForm,/name="revision"/);
  assert.equal((await projectDetail(DB,publicPath)).title,fields.title);
  const published=await row();
  assert.equal((await owner(entry,{...fields,revision:published.revision,action:'archived'})).status,303);
  assert.deepEqual(await addedProjects(DB),[]);
  assert.equal(await projectDetail(DB,publicPath),null);
  assert.equal((await publishedProjects(DB)).length,2);
  assert.equal((await row()).status,'archived');
  console.log('PASS D1 project create, safe update, publish, public lookup, validation, stable slug, stale edit, and withdrawal');
}finally{
  await mf.dispose();
}
