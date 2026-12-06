import {boundedForm} from './owner.mjs';

export const commentSlug=/^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/comments\/?$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const statusSet=new Set(['pending','approved','spam','deleted']);
const esc=value=>String(value??'').replace(/[<>&"']/g,key=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;' })[key]);
const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
const error=(message,status)=>new Response(message,{status,headers:{...common,'Content-Type':'text/plain; charset=utf-8'}});
const back=(where)=>new Response(null,{status:303,headers:{...common,Location:where}});
const formPath=key=>'/blog/'+key+'/comments';
const article=key=>'/blog/'+key+'/';
const daily=60, perPost=120, stored=3000;
const formatBody=value=>esc(value).replaceAll('\n','<br>');

export function publicCommentOrigin(env){
  try {
    const url=new URL(env.COMMENT_ORIGIN);
    return url.protocol==='https:'&&url.origin===env.COMMENT_ORIGIN?url.origin:null;
  } catch {return null;}
}
export async function showComments(request,env,post){
  if(new URL(request.url).origin!==publicCommentOrigin(env))return '';
  const slug=post.slug;
  try {
    const {results}=await env.DB.prepare("SELECT display_name,body,created_at FROM comments WHERE post_id=? AND status='approved' ORDER BY created_at,id LIMIT 120").bind(post.id).all();
    const message=new URL(request.url).searchParams.get('comment')==='submitted'?'<p role="status">Thanks. Your comment is awaiting moderation.</p>':'';
    return '<section id="comments" class="article-comments"><h2>Comments</h2>'+message+
      (results.length?'<ol>'+results.map(row=>'<li><strong>'+esc(row.display_name)+'</strong> <time datetime="'+esc(row.created_at)+'">'+esc(row.created_at.slice(0,10))+'</time><p>'+formatBody(row.body)+'</p></li>').join('')+'</ol>':'<p>No approved comments yet.</p>')+
      '<form class="form" method="post" action="'+formPath(slug)+'"><label>Display name <input name="displayName" maxlength="70" required></label>'+
      '<label>Comment <textarea name="body" maxlength="1500" rows="4" required></textarea></label><p>Your display name and comment are public only after approval. Do not include private information.</p>'+
      '<button class="btn" type="submit">Submit for moderation</button></form></section>';
  } catch {
    return '<section id="comments" class="article-comments"><h2>Comments</h2><p>Comments are temporarily unavailable.</p></section>';
  }
}
export async function submitComment(request,env,slug){
  const allowed=publicCommentOrigin(env);
  if(!allowed||new URL(request.url).origin!==allowed||slug.length>80)return error('Not found',404);
  if(request.method!=='POST')return error('Method not allowed',405);
  if(request.headers.get('Origin')!==allowed)return error('Invalid request origin',403);
  const fields=await boundedForm(request,20000);
  const displayName=fields?.get('displayName')?.trim()??'';
  const body=(fields?.get('body')??'').replaceAll('\r\n','\n').trim();
  if(!displayName||!body||displayName.length>70||body.length>1500||/[\u0000-\u001f\u007f]/.test(displayName)||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(body))return error('Enter a valid display name and comment.',400);
  const now=new Date().toISOString();
  const day=now.slice(0,10);
  // One SQLite write: a burst of simultaneous requests cannot overshoot the three limits.
  const result=await env.DB.prepare("INSERT INTO comments(id,post_id,display_name,body,status,created_at,day) SELECT ?,p.id,?,?,'pending',?,? FROM posts p WHERE p.slug=? AND p.status='published' AND (SELECT COUNT(*) FROM comments WHERE day=?)<? AND (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id AND c.status IN ('pending','approved'))<? AND (SELECT COUNT(*) FROM comments)<?")
    .bind(crypto.randomUUID(),displayName,body,now,day,slug,day,daily,perPost,stored).run();
  if(result.meta.changes)return back(article(slug)+'?comment=submitted#comments');
  const post=await env.DB.prepare("SELECT 1 FROM posts WHERE slug=? AND status='published'").bind(slug).first();
  return post?error('Comments have reached their limit. Try again later.',429):error('Not found',404);
}
export function moderateRoute(path){
  return path==='/admin/comments'||path==='/admin/comments/'||path.startsWith('/admin/comments/');
}
export async function moderate(request,env,view){
  const url=new URL(request.url);
  const {pathname}=url;
  if(request.method==='POST'){
    const id=pathname.slice('/admin/comments/'.length);
    if(!uuid.test(id))return view('Comment not found','',404,true);
    const action=(await boundedForm(request,160))?.get('action');
    if(!['approved','pending','spam','deleted'].includes(action))return view('Invalid comment action','',400,true);
    const result=await env.DB.prepare("UPDATE comments SET status=?,display_name=CASE WHEN ?='deleted' THEN '' ELSE display_name END,body=CASE WHEN ?='deleted' THEN '' ELSE body END WHERE id=? AND status<>'deleted'")
      .bind(action,action,action,id).run();
    if(!result.meta.changes)return view('Comment not found','',404,true);
    return back('/admin/comments/?status='+action);
  }
  if(pathname!=='/admin/comments'&&pathname!=='/admin/comments/')return view('Comment not found','',404,true);
  const requested=url.searchParams.get('status')??'pending';
  const filter=statusSet.has(requested)?requested:'pending';
  const {results}=await env.DB.prepare('SELECT c.id,c.body,c.display_name,c.created_at,p.title,p.slug,p.status AS post_status FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.status=? ORDER BY c.created_at DESC,c.id LIMIT 100')
    .bind(filter).all();
  const links=[...statusSet].map(status=>'<a class="btn" href="/admin/comments/?status='+status+'"'+(filter===status?' aria-current="page"':'')+'>'+status+'</a>').join('');
  const forms=results.map(row=>{
    const report='<article><h2>'+esc(row.display_name||'Removed comment')+'</h2><p>'+esc(row.title)+' · '+esc(row.post_status)+' · '+esc(row.created_at.slice(0,10))+'</p>'+
      (row.body?'<p>'+formatBody(row.body)+'</p>':'');
    if(filter==='deleted')return report+'</article>';
    const controls=[
      ['approved','Approve comment'],['pending','Move to pending'],['spam','Mark as spam'],['deleted','Delete comment text']
    ].filter(([state])=>state!==filter).map(([state,label])=>'<button class="btn" type="submit" name="action" value="'+state+'">'+label+'</button>').join('');
    return report+'<form method="post" action="/admin/comments/'+esc(row.id)+'" class="inline-links">'+controls+'</form></article>';
  }).join('');
  return view('Moderate comments','<nav class="inline-links" aria-label="Comment status">'+links+'</nav><div class="comment-queue">'+(forms||'<p>No '+esc(filter)+' comments.</p>')+'</div>',200,true);
}
