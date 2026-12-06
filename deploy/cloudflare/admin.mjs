import {boundedForm,enabledOrigin,endSession,readSession,startSession} from './owner.mjs';
import {css} from './dist/assets.mjs';
import {richEditor} from './dist/rich-editor.mjs';
import {moderate,moderateRoute} from './comments.mjs';
import {findInlineImages} from './markdown.mjs';
import {manageProjects,projectRoute} from './projects.mjs';
import {deleteUnusedMedia,imageId,inspectMedia,listMedia,readMedia,uploadMedia} from './media.mjs';

const esc=value=>String(value??'').replace(/[<>&"']/g,key=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;' })[key]);
const baseHeaders={'Cache-Control':'no-store, private','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function view(title,body,status=200,loggedIn=false,withEditor=false){
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · Portfolio admin</title>'+css.map(s=>'<link rel="stylesheet" href="'+s+'">').join('')+(withEditor?'<link rel="stylesheet" href="'+richEditor.css+'"><script type="module" src="'+richEditor.js+'"></script>':'')+'</head><body><div class="portfolio-site"><header class="wrap top"><a class="brand" href="/">Błażej Pajor<span>.</span></a>'+(loggedIn?'<nav aria-label="Admin"><a href="/admin/">Writing dashboard</a><a href="/admin/posts/new">New post</a><a href="/admin/media/">Media library</a><a href="/admin/comments/">Comments</a><a href="/admin/projects/">Projects</a></nav>':'')+'</header><main class="wrap"><header class="page-head"><span class="mono eyebrow">OWNER / WRITING</span><h1>'+esc(title)+'</h1></header>'+body+'</main></div></body></html>',{status,headers:{...baseHeaders,'Content-Type':'text/html; charset=utf-8'}});
}
const redirect=(path,cookie)=>new Response(null,{status:303,headers:{...baseHeaders,Location:path,...(cookie?{'Set-Cookie':cookie}:{})}});
const signIn=(invalid=false)=>view('Sign in','<form class="form" action="/admin/login" method="post"><label>Owner key <input name="key" type="password" minlength="64" maxlength="64" pattern="[a-f0-9]{64}" autocomplete="current-password" required></label>'+(invalid?'<p role="alert">Sign-in failed.</p>':'')+'<button class="btn" type="submit">Sign in</button></form>',invalid?401:200);
const mm=(row)=>typeof row==='string'&&row.length>0;
const textFields={title:160,slug:80,excerpt:600,markdown:20000,seoTitle:160,seoDescription:600,tags:500,coverId:36,coverAlt:160};
const defaults={title:'',slug:'',excerpt:'',markdown:'',seo_title:'',seo_description:'',tags:'[]',status:'draft',cover_id:null,cover_alt:''};
const select='id,slug,title,excerpt,markdown,status,seo_title,seo_description,tags,published_at,updated_at,cover_id,cover_alt,media_revision';
const formatTags=value=>JSON.parse(value).join(', ');
function editor(row=defaults,error='',status=200,images=[],conflict=false){
  const action=row.id?'/admin/posts/'+row.id:'/admin/posts/new';
  if(conflict){
    const copyInput=(label,value)=>'<label>'+label+' <input readonly value="'+esc(value)+'"></label>';
    const copyArea=(label,value,rows)=>'<label>'+label+' <textarea readonly rows="'+rows+'">\n'+esc(value)+'</textarea></label>';
    return view('Edit post','<p role="alert">'+esc(error)+'</p><p><a href="'+action+'" target="_blank" rel="noopener">Open latest version in a new tab</a>. Copy any changes you want to keep.</p><div class="form">'+
      copyInput('Title',row.title)+copyInput('Slug',row.slug)+copyArea('Excerpt',row.excerpt,3)+copyArea('Article Markdown',row.markdown,14)+
      copyInput('Tags, comma-separated',row.submittedTags??formatTags(row.tags))+copyInput('SEO title',row.seo_title)+copyArea('SEO description',row.seo_description,2)+
      copyInput('Cover image ID',row.cover_id)+copyInput('Image description',row.cover_alt)+'</div>',status,true);
  }
  const displayState=row.published_at?'<p>Published URL: <a href="/blog/'+esc(row.slug)+'/">/blog/'+esc(row.slug)+'/</a></p>':'';
  const mediaOptions='<option value="">No cover</option>'+images.map(image=>'<option value="'+esc(image.id)+'"'+(image.id===row.cover_id?' selected':'')+'>'+esc(image.label||'Image '+image.id.slice(0,8))+' ('+image.width+'×'+image.height+')</option>').join('');
  return view(row.id?'Edit post':'New post',displayState+(error?'<p role="alert">'+esc(error)+'</p>':'')+
    '<form class="form" method="post" action="'+action+'">'+(row.id?'<input type="hidden" name="revision" value="'+esc(row.media_revision)+'">':'')+'<label>Title <input name="title" maxlength="160" required value="'+esc(row.title)+'"></label>'+
    '<label>Slug <input name="slug" maxlength="80" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="'+esc(row.slug)+'"'+(row.published_at?' readonly':'')+'></label>'+
    '<label>Excerpt <textarea name="excerpt" maxlength="600" rows="3">'+esc(row.excerpt)+'</textarea></label>'+
    '<div id="portfolio-rich-editor" hidden></div><label id="portfolio-markdown-fallback">Article Markdown <textarea id="portfolio-markdown" name="markdown" maxlength="20000" rows="14">'+esc(row.markdown)+'</textarea></label>'+
    '<label>Tags, comma-separated <input name="tags" maxlength="500" value="'+esc(row.submittedTags??formatTags(row.tags))+'"></label>'+
    '<label>SEO title <input name="seoTitle" maxlength="160" value="'+esc(row.seo_title)+'"></label>'+
    '<label>SEO description <textarea name="seoDescription" maxlength="600" rows="2">'+esc(row.seo_description)+'</textarea></label>'+
    '<fieldset class="media-cover" id="portfolio-cover"><legend>Cover image (optional)</legend><label>Cover from media library <select name="coverId">'+mediaOptions+'</select></label><label>Image description <input name="coverAlt" maxlength="160" value="'+esc(row.cover_alt)+'"></label>'+
    '<label data-cover-controls hidden>Choose cover image <input type="file" accept="image/jpeg,image/png,image/webp"></label><p data-cover-status role="status"></p><img data-cover-preview alt=""'+(row.cover_id?' src="/admin/media/'+esc(row.cover_id)+'"':' hidden')+'><button type="button" class="btn" data-cover-remove hidden>Remove cover</button><noscript><p>JavaScript is required only to upload new images. You can select an existing cover without it.</p></noscript></fieldset>'+
    '<div class="inline-links"><button class="btn" name="action" value="draft" type="submit">Save draft</button><button class="btn" name="action" value="published" type="submit">Publish</button>'+
    (row.id?'<button class="btn" name="action" value="archived" type="submit">Archive</button>':'')+'</div></form>',status,true,true);
}
async function update(request,env,previous){
  const data=await boundedForm(request,65000);
  const clipped=(name,fallback='')=>{
    const value=data?.get(name);
    return typeof value==='string'?value.slice(0,textFields[name]):fallback;
  };
  const retry=data?{...(previous??defaults),title:clipped('title'),slug:previous?.published_at?previous.slug:clipped('slug'),
    excerpt:clipped('excerpt'),markdown:clipped('markdown'),seo_title:clipped('seoTitle'),seo_description:clipped('seoDescription'),
    submittedTags:clipped('tags'),cover_id:imageId.test(clipped('coverId'))?clipped('coverId'):null,cover_alt:clipped('coverAlt')}:previous??defaults;
  const fail=async (message,status,conflict=false)=>editor(retry,message,status,conflict?[]:await listMedia(env.DB),conflict);
  if(!data)return fail('The form could not be read.',400);
  const originalRevision=data.get('revision');
  if(previous&&originalRevision!==previous.media_revision)return fail('The post changed since you opened this editor. Nothing was saved.',409,true);
  const fields={};
  for(const [name,max] of Object.entries(textFields)){
    const value=data.get(name)??((name==='coverId'||name==='coverAlt')?'':null);
    if(typeof value!=='string'||value.length>max)return fail('Invalid '+name+'.',400);
    fields[name]=value.trim();
  }
  if(fields.coverId&&(!imageId.test(fields.coverId)||!fields.coverAlt||!await env.DB.prepare('SELECT 1 FROM images WHERE id=?').bind(fields.coverId).first()))return fail('Choose a valid cover and enter its image description.',400);
  const inline=findInlineImages(fields.markdown);
  if(!inline)return fail('Use images from the media library with alt text (maximum 12 per article).',400);
  if(inline.length){
    const {results}=await env.DB.prepare('SELECT id FROM images WHERE id IN ('+inline.map(()=>'?').join(',')+')').bind(...inline).all();
    if(results.length!==inline.length)return fail('An inline image is no longer available.',400);
  }
  const action=data.get('action')||'draft';
  const tags=[...new Set(fields.tags.split(',').map(s=>s.trim()).filter(Boolean))];
  if(!mm(fields.title)||!slugPattern.test(fields.slug)||tags.length>20||tags.some(s=>s.length>60)||!['draft','published','archived'].includes(action)||
      (!previous&&action==='archived')||(action==='published'&&!mm(fields.markdown)))return fail('Check required fields and publication status.',400);
  if(previous?.published_at&&previous.slug!==fields.slug)return fail('The address of a published article cannot change.',409);
  const time=new Date(Math.max(Date.now(),previous?Date.parse(previous.updated_at)+1:0)).toISOString();
  const publishedAt=previous?.published_at??(action==='published'?time:null);
  const id=previous?.id??crypto.randomUUID();
  const values=[fields.slug,fields.title,fields.excerpt,fields.markdown,action,fields.seoTitle,fields.seoDescription,JSON.stringify(tags),fields.coverId||null,fields.coverAlt];
  const revision=crypto.randomUUID();
  const write=previous?
    await env.DB.prepare('UPDATE OR IGNORE posts SET slug=?,title=?,excerpt=?,markdown=?,status=?,seo_title=?,seo_description=?,tags=?,cover_id=?,cover_alt=?,updated_at=?,published_at=?,media_revision=? WHERE id=? AND media_revision=?')
      .bind(...values,time,publishedAt,revision,id,originalRevision):
    await env.DB.prepare('INSERT OR IGNORE INTO posts (slug,title,excerpt,markdown,status,seo_title,seo_description,tags,cover_id,cover_alt,created_at,updated_at,published_at,id,media_revision) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(...values,time,time,publishedAt,id,revision);
  // Only the write that wins the revision may change associations. D1 batches are atomic.
  const [result]=await env.DB.batch([
    write,
    env.DB.prepare('DELETE FROM post_inline_images WHERE post_id=? AND EXISTS (SELECT 1 FROM posts WHERE id=? AND media_revision=?)').bind(id,id,revision),
    ...inline.map(image=>env.DB.prepare('INSERT INTO post_inline_images(post_id,image_id) SELECT id,? FROM posts WHERE id=? AND media_revision=?').bind(image,id,revision))
  ]);
  if(!result.meta.changes){
    const current=previous&&await env.DB.prepare('SELECT media_revision FROM posts WHERE id=?').bind(id).first();
    if(previous&&current?.media_revision!==originalRevision)return fail('The post changed since you opened this editor. Nothing was saved.',409,true);
    return fail('The slug is already in use. Choose a different slug.',409);
  }
  return redirect('/admin/posts/'+id);
}
export async function admin(request,env){
  const {pathname,origin}=new URL(request.url);
  const allowed=enabledOrigin(env);
  if(!allowed||origin!==allowed)return view('Administration unavailable','',503);
  const method=request.method;
  if(!['GET','HEAD','POST'].includes(method))return view('Method not allowed','',405);
  if(method==='POST'&&request.headers.get('Origin')!==allowed)return view('Invalid request origin','',403);
  if(pathname==='/admin/login'){
    if(method!=='POST')return signIn();
    const cookie=await startSession(request,env);
    return cookie?redirect('/admin/',cookie):signIn(true);
  }
  const session=await readSession(request,env);
  if(!session)return method==='POST'?view('Sign-in required','',401):redirect('/admin/login');
  if(projectRoute(pathname))return manageProjects(request,env,view);
  if(moderateRoute(pathname))return moderate(request,env,view);
  if(pathname==='/admin/media/options'&&method==='GET'){
    const images=await listMedia(env.DB);
    return Response.json(images.map(row=>({id:row.id,filename:row.label||'Image '+row.id.slice(0,8),altText:row.label??'',url:'/media/'+row.id})),{headers:baseHeaders});
  }
  if(pathname==='/admin/media/upload'&&method==='POST')return uploadMedia(request,env.DB);
  if((pathname==='/admin/media'||pathname==='/admin/media/')&&method!=='POST'){
    const images=await listMedia(env.DB);
    return view('Media library','<p>Preview and reuse uploaded covers. Only unreferenced images can be deleted.</p>'+
      (images.length?'<div class="rows">'+images.map(image=>'<a href="/admin/media/manage/'+esc(image.id)+'"><span class="mono">'+image.width+'×'+image.height+'</span><div><strong>'+esc(image.label||'Image '+image.id.slice(0,8))+'</strong><p>'+Math.ceil(image.bytes/1024)+' KiB · '+image.refs+' linked posts</p></div></a>').join('')+'</div>':'<p>No images yet.</p>'),200,true);
  }
  if(pathname.startsWith('/admin/media/manage/')){
    const id=pathname.slice('/admin/media/manage/'.length);
    if(!imageId.test(id))return view('Image not found','',404,true);
    const image=await inspectMedia(env.DB,id);
    if(!image)return view('Image not found','',404,true);
    if(method==='POST'){
      const input=await boundedForm(request,128);
      if(input?.get('confirm')!=='delete')return view('Missing confirmation','',400,true);
      if(!await deleteUnusedMedia(env.DB,id))return view('Image is still in use','<p>Detach it from every post, including drafts and archived posts, before deleting it.</p>',409,true);
      return redirect('/admin/media/');
    }
    const detail='<p>'+image.width+'×'+image.height+' · '+Math.ceil(image.bytes/1024)+' KiB · '+image.refs+' linked posts</p>'+
      '<figure class="cover-image"><img src="/admin/media/'+esc(id)+'" alt="Cover preview"></figure>';
    return view('Manage image',detail+(image.refs?'<p>Detach this image from every post before deleting it.</p>':
      '<form method="post" class="form"><p>Deleting this unused image is permanent.</p><button class="btn" type="submit" name="confirm" value="delete">Delete unused image</button></form>'),200,true);
  }
  if(pathname.startsWith('/admin/media/')&&method!=='POST')return readMedia(request,env.DB,pathname.slice('/admin/media/'.length),true);
  if(pathname==='/admin/logout'&&method==='POST')return redirect('/admin/login',await endSession(env,session));
  if((pathname==='/admin/'||pathname==='/admin')&&method!=='POST'){
    const {results}=await env.DB.prepare('SELECT id,title,status FROM posts ORDER BY updated_at DESC LIMIT 100').all();
    return view('Publishing dashboard','<div class="inline-links"><a class="btn" href="/admin/posts/new">New post</a><form method="post" action="/admin/logout"><button class="btn" type="submit">Sign out</button></form></div>'+
      (results.length?'<div class="rows">'+results.map(row=>'<a href="/admin/posts/'+esc(row.id)+'"><span class="mono">'+esc(row.status)+'</span><strong>'+esc(row.title)+'</strong></a>').join('')+'</div>':'<p>No posts yet.</p>'),200,true);
  }
  if(pathname==='/admin/posts/new')return method==='POST'?update(request,env,null):editor(defaults,'',200,await listMedia(env.DB));
  const id=pathname.startsWith('/admin/posts/')?pathname.slice('/admin/posts/'.length):'';
  if(uuid.test(id)){
    const post=await env.DB.prepare('SELECT '+select+' FROM posts WHERE id=?').bind(id).first();
    if(post)return method==='POST'?update(request,env,post):editor(post,'',200,await listMedia(env.DB));
  }
  return view('Not found','',404,true);
}
