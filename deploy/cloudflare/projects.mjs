import {boundedForm} from './owner.mjs';
import {projectDefaults} from './dist/assets.mjs';

const esc=value=>String(value??'').replace(/[<>&"']/g,key=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;' })[key]);
const idx='/admin/projects/';
const adminPath=path=>idx+path.split('/')[2];
const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const slugPattern=/^\/admin\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const newIdx=idx+'entries/';
const newForm=idx+'new';
const slugOK=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const projectLimit=40;
const workPath=slug=>'/work/'+slug+'/';
const validSlug=slug=>typeof slug==='string'&&slug.length<=70&&slugOK.test(slug)&&slug!=='new'&&!projectDefaults.some(item=>item.path==='/projects/'+slug+'/');
const toPublic=row=>({path:workPath(row.slug),title:row.title,summary:row.summary,source:validSource(row.source_url)?row.source_url:'',managed:true});
function validSource(value){
  if(value==='')return true;
  if(value.length>400||/[\s\u0000-\u001f\u007f]/.test(value))return false;
  try {
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password&&url.href===value;
  }catch{return false;}
}
const safe=(value,limit)=>value.length>0&&value.length<=limit&&!/[\u0000-\u001f\u007f]/.test(value);

async function baselineProjects(db){
  const {results}=await db.prepare("SELECT path,title,summary FROM project_copy WHERE path IN (?,?)").bind(...projectDefaults.map(item=>item.path)).all();
  const byPath=new Map(results.map(row=>[row.path,row]));
  return projectDefaults.map(item=>byPath.get(item.path)??item);
}
export async function addedProjects(db){
  const {results}=await db.prepare("SELECT slug,title,summary,source_url FROM new_projects WHERE status='published' ORDER BY updated_at DESC,slug LIMIT ?").bind(projectLimit).all();
  return results.filter(row=>validSlug(row.slug)).map(toPublic);
}
export async function publishedProjects(db){
  const known=await baselineProjects(db);
  return [...known,...await addedProjects(db)];
}
export async function projectDetail(db,pathname){
  const match=/^\/work\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname);
  if(!match||!validSlug(match[1]))return null;
  const row=await db.prepare("SELECT slug,title,summary,source_url FROM new_projects WHERE slug=? AND status='published'").bind(match[1]).first();
  return row?toPublic(row):null;
}
const escapeForm=value=>String(value??'');
const go=path=>new Response(null,{status:303,headers:{...common,Location:path}});
function newProjectEditor(view,previous,values=previous??{},message='',status=200,stale=false){
  const formAction=previous?newIdx+previous.slug:newForm;
  const title=previous?'Edit project':'New project';
  return view(title,(message?'<p role="alert">'+esc(message)+'</p>':'')+
    (previous?'<p>Status: '+esc(previous.status)+(previous.status==='published'?' · <a href="'+esc(workPath(previous.slug))+'">Open public project</a>':'')+'</p>':'')+
    (stale?'<p><a href="'+esc(formAction)+'" target="_blank" rel="noopener">Open latest version in a new tab</a>. Copy any changes you want to keep.</p>':'')+
    '<form class="form" method="post" action="'+esc(formAction)+'">'+
    (previous&&!stale?'<input type="hidden" name="revision" value="'+esc(previous.revision)+'">':'')+
    '<label>Project URL slug <input name="slug" required maxlength="70" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="'+esc(previous?.slug??values.slug)+'"'+(previous?' readonly':'')+'></label>'+
    '<label>Project title <input name="title" maxlength="100" required value="'+esc(values.title)+'"></label>'+
    '<label>Project summary <textarea name="summary" maxlength="480" rows="4" required>'+esc(values.summary)+'</textarea></label>'+
    '<label>Project link (optional, HTTPS) <input name="source" type="url" maxlength="400" value="'+esc(values.source_url)+'"></label>'+
    (stale?'':'<div class="inline-links"><button class="btn" type="submit" name="action" value="draft">Save draft</button><button class="btn" type="submit" name="action" value="published">Publish project</button>'+
      (previous?'<button class="btn" type="submit" name="action" value="archived">Withdraw project</button>':'')+'</div>')+'</form>',status,true);
}
async function writeProject(request,db,view,previous){
  const data=await boundedForm(request,9000);
  if(!data)return newProjectEditor(view,previous,previous??{},'The form could not be read.',400);
  const fields={slug:escapeForm(data.get('slug')),title:escapeForm(data.get('title')),summary:escapeForm(data.get('summary')),source_url:escapeForm(data.get('source'))};
  const action=data.get('action');
  const retry=Object.fromEntries(Object.entries(fields).map(([field,value])=>[field,value.slice(0,field==='slug'?70:field==='title'?100:field==='summary'?480:400)]));
  const fail=(message,status,stale=false)=>newProjectEditor(view,previous,retry,message,status,stale);
  const originalRevision=data.get('revision');
  if(previous&&originalRevision!==previous.revision)return fail('This project changed since you opened it. Nothing was saved.',409,true);
  for(const name of Object.keys(fields))fields[name]=fields[name].trim();
  fields.summary=fields.summary.replace(/[\r\n]+/g,' ');
  if(/^https:\/\//i.test(fields.source_url)&&fields.source_url.length<=400&&!/[\s\u0000-\u001f\u007f]/.test(fields.source_url)){
    try {fields.source_url=new URL(fields.source_url).href;} catch {}
  }
  if(!validSlug(fields.slug)||previous&&previous.slug!==fields.slug||!safe(fields.title,100)||!safe(fields.summary,480)||
    !validSource(fields.source_url)||!['draft','published','archived'].includes(action)||!previous&&action==='archived')return fail('Check the title, summary, URL slug and optional HTTPS link.',400);
  const values=[fields.title,fields.summary,fields.source_url,action,crypto.randomUUID(),new Date().toISOString()];
  const result=previous?
    await db.prepare('UPDATE new_projects SET title=?,summary=?,source_url=?,status=?,revision=?,updated_at=? WHERE slug=? AND revision=?').bind(...values,previous.slug,originalRevision).run():
    await db.prepare('INSERT OR IGNORE INTO new_projects(title,summary,source_url,status,revision,updated_at,slug) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM new_projects)<?').bind(...values,fields.slug,projectLimit).run();
  if(!result.meta.changes)return fail(previous?'This project changed since you opened it. Nothing was saved.':'The slug is already in use or the project limit was reached.',409,Boolean(previous));
  return go(newIdx+fields.slug);
}
export function projectRoute(path){
  return path==='/admin/projects'||path===idx||path.startsWith(idx);
}
export async function manageProjects(request,env,view){
  const {pathname}=new URL(request.url);
  if((pathname==='/admin/projects'||pathname===idx)&&request.method!=='POST'){
    const projects=await baselineProjects(env.DB);
    const {results}=await env.DB.prepare('SELECT slug,title,status FROM new_projects ORDER BY updated_at DESC,slug LIMIT ?').bind(projectLimit).all();
    const added='<h2>Added projects</h2><p><a class="btn" href="'+newForm+'">New project</a></p>'+(results.length?
      '<div class="rows">'+results.map(item=>'<a href="'+newIdx+esc(item.slug)+'"><span class="mono">'+esc(item.status)+'</span><strong>'+esc(item.title)+'</strong></a>').join('')+'</div>':'<p>No added projects yet.</p>');
    return view('Project copy','<p>Edit the public title and summary of either approved project. Project URLs, screenshots and repository links cannot change here.</p><div class="rows">'+projects.map(item=>'<a href="'+esc(adminPath(item.path))+'"><div><strong>'+esc(item.title)+'</strong><p>'+esc(item.summary)+'</p></div></a>').join('')+'</div>'+added,200,true);
  }
  if(pathname===newForm)return request.method==='POST'?writeProject(request,env.DB,view,null):newProjectEditor(view,null);
  if(pathname.startsWith(newIdx)){
    const slug=pathname.slice(newIdx.length);
    const previous=validSlug(slug)&&await env.DB.prepare('SELECT slug,title,summary,source_url,status,revision FROM new_projects WHERE slug=?').bind(slug).first();
    if(!previous)return view('Project not found','',404,true);
    return request.method==='POST'?writeProject(request,env.DB,view,previous):newProjectEditor(view,previous);
  }
  const slug=slugPattern.exec(pathname)?.[1];
  const base=projectDefaults.find(item=>item.path==='/projects/'+slug+'/');
  if(!base)return view('Project not found','',404,true);
  if(request.method==='POST'){
    const data=await boundedForm(request,9000);
    const action=data?.get('action');
    if(action==='reset')await env.DB.prepare('DELETE FROM project_copy WHERE path=?').bind(base.path).run();
    else if(action==='publish'){
      const title=data.get('title')?.trim()??'', summary=data.get('summary')?.trim()??'';
      if(!safe(title,100)||!safe(summary,480))return view('Invalid project text','<p>Enter a short title and summary.</p>',400,true);
      await env.DB.prepare('INSERT INTO project_copy(path,title,summary) VALUES (?,?,?) ON CONFLICT(path) DO UPDATE SET title=excluded.title,summary=excluded.summary').bind(base.path,title,summary).run();
    }else return view('Invalid project action','',400,true);
    return new Response(null,{status:303,headers:{...common,Location:adminPath(base.path)}});
  }
  const item=await env.DB.prepare('SELECT title,summary FROM project_copy WHERE path=?').bind(base.path).first();
  const shown=item??base;
  return view('Edit project copy','<p><a href="'+esc(base.path)+'">Open public project</a></p><form class="form" method="post"><label>Project title <input name="title" maxlength="100" required value="'+esc(shown.title)+'"></label>'+
    '<label>Project summary <textarea name="summary" maxlength="480" rows="4" required>'+esc(shown.summary)+'</textarea></label><div class="inline-links"><button class="btn" type="submit" name="action" value="publish">Publish project copy</button>'+
    (item?'<button class="btn" type="submit" name="action" value="reset">Restore reviewed copy</button>':'')+'</div></form>',200,true);
}
