import {boundedForm} from './owner.mjs';
import {projectDefaults} from './dist/assets.mjs';

const esc=value=>String(value??'').replace(/[<>&"']/g,key=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;' })[key]);
const idx='/admin/projects/';
const adminPath=path=>idx+path.split('/')[2];
const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const slugPattern=/^\/admin\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const safe=(value,limit)=>value.length>0&&value.length<=limit&&!/[\u0000-\u001f\u007f]/.test(value);

export async function publishedProjects(db){
  const {results}=await db.prepare("SELECT path,title,summary FROM project_copy WHERE path IN (?,?)").bind(...projectDefaults.map(item=>item.path)).all();
  const byPath=new Map(results.map(row=>[row.path,row]));
  return projectDefaults.map(item=>byPath.get(item.path)??item);
}
export function projectRoute(path){
  return path==='/admin/projects'||path===idx||path.startsWith(idx);
}
export async function manageProjects(request,env,view){
  const {pathname}=new URL(request.url);
  if((pathname==='/admin/projects'||pathname===idx)&&request.method!=='POST'){
    const projects=await publishedProjects(env.DB);
    return view('Project copy','<p>Edit the public title and summary of either approved project. Project URLs, screenshots and repository links cannot change here.</p><div class="rows">'+projects.map(item=>'<a href="'+esc(adminPath(item.path))+'"><div><strong>'+esc(item.title)+'</strong><p>'+esc(item.summary)+'</p></div></a>').join('')+'</div>',200,true);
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
