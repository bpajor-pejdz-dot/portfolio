import {css,publicPaths} from './dist/assets.mjs';
import {admin} from './admin.mjs';
import {markup} from './markdown.mjs';
import {readMedia} from './media.mjs';
import {enabledOrigin,readSession} from './owner.mjs';
import {commentSlug,showComments,submitComment} from './comments.mjs';
import {addedProjects,projectDetail,publishedProjects} from './projects.mjs';
import {mcp} from './mcp.mjs';

const origin='https://bpajor.dev';
const common={'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':'no-store'};
const secure={"Content-Security-Policy":"default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const response=(body,type,status=200,headers={})=>new Response(body,{status,headers:{...common,...headers,'Content-Type':type}});
const json=(value,status=200)=>response(JSON.stringify(value),'application/json; charset=utf-8',status);
const esc=value=>String(value??'').replace(/[<>&"']/g,key=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;' })[key]);
const eligible=/^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const nav='<nav aria-label="Main"><a href="/projects/">Projects</a><a href="/about/">Experience</a><a href="/blog/" aria-current="page">Writing</a><a href="/contact/">Contact</a></nav>';
function page(title,path,content,status=200,description="") {
  return response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · Błażej Pajor</title>'+(description?'<meta name="description" content="'+esc(description)+'">':'')+'<link rel="canonical" href="'+origin+path+'">'+css.map(s=>'<link rel="stylesheet" href="'+s+'">').join('')+'</head><body><div class="portfolio-site"><a class="skip" href="#main">Skip to content</a><header class="wrap top"><a class="brand" href="/">Błażej Pajor<span>.</span></a>'+nav+'</header><main class="wrap" id="main" tabindex="-1">'+content+'</main><footer class="wrap footer"><span>Błażej Pajor</span><div class="footer-links"><a href="/search/">Search the portfolio</a><a href="/contact/">Contact</a></div></footer></div></body></html>','text/html; charset=utf-8',status,secure);
}
function heading(label,title,body='') {
  return '<header class="page-head"><span class="mono eyebrow">'+label+'</span><h1>'+esc(title)+'</h1>'+(body?'<p class="lede">'+esc(body)+'</p>':'')+'</header>';
}
const blogPath=slug=>'/blog/'+slug+'/';
const validDate=value=>/^\d{4}-\d{2}-\d{2}/.test(value??'')?value.slice(0,10):'';
const mapPost=row=>({id:row.id,slug:row.slug,title:row.title,excerpt:row.excerpt,status:'published',publishedAt:row.published_at,tags:JSON.parse(row.tags),...(row.markdown===undefined?{}:{contentMarkdown:row.markdown})});
const list=async (db,limit=100)=>(await db.prepare("SELECT id,slug,title,excerpt,published_at,tags FROM posts WHERE status='published' ORDER BY published_at DESC,slug LIMIT ?").bind(limit).all()).results.filter(row=>eligible.test(blogPath(row.slug))&&row.slug.length<=80);
async function worker(request,env) {
  const {pathname,origin:requestOrigin}=new URL(request.url);
  if(pathname==='/mcp'||pathname==='/mcp/')return mcp(request,env);
  if(pathname==='/admin'||pathname.startsWith('/admin/'))return admin(request,env);
  if(pathname.startsWith('/api/admin/'))return json({error:'Administration API unavailable'},503);
  const commentPath=commentSlug.exec(pathname);
  if(commentPath)return submitComment(request,env,commentPath[1]);
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  if(pathname.startsWith('/media/')){
    const id=pathname.slice('/media/'.length);
    const publicImage=await readMedia(request,env.DB,id);
    if(publicImage.status!==404||requestOrigin!==enabledOrigin(env)||!await readSession(request,env))return publicImage;
    return readMedia(request,env.DB,id,true);
  }
  const api=pathname.startsWith('/api/');
  if(pathname==='/api/projects')return json(await publishedProjects(env.DB));
  if(pathname==='/work'||pathname.startsWith('/work/')){
    const project=await projectDetail(env.DB,pathname);
    if(!project)return page('Not found','/projects/',heading('PERSONAL WORK','Project not found'),404);
    if(pathname!==project.path)return new Response(null,{status:308,headers:{Location:project.path,...common}});
    const source=project.source?'<p><a class="textlink" href="'+esc(project.source)+'" rel="noopener noreferrer">Project link →</a></p>':'';
    return page(project.title,project.path,'<p><a class="crumb" href="/projects/">← All projects</a></p>'+heading('PERSONAL WORK',project.title,project.summary)+source,200,project.summary);
  }
  if(pathname==='/blog')return new Response(null,{status:308,headers:{Location:'/blog/',...common}});
  const detail=eligible.exec(pathname);
  const apiDetail=/^\/api\/posts\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(pathname);
  if(pathname==='/blog/'||pathname==='/api/posts'||pathname==='/sitemap.xml'||pathname==='/rss.xml') {
    const rows=await list(env.DB);
    if(api)return json(rows.map(mapPost));
    if(pathname==='/sitemap.xml'){
      const paths=[...new Set([...publicPaths,...rows.map(row=>blogPath(row.slug)),...(await addedProjects(env.DB)).map(row=>row.path)])];
      return response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(path=>'<url><loc>'+esc(origin+path)+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8');
    }
    if(pathname==='/rss.xml')return response('<rss version="2.0"><channel><title>Błażej Pajor</title><link>'+origin+'</link><description>Writing</description>'+rows.map(row=>'<item><title>'+esc(row.title)+'</title><link>'+origin+blogPath(row.slug)+'</link><guid>'+origin+blogPath(row.slug)+'</guid></item>').join('')+'</channel></rss>','application/rss+xml; charset=utf-8');
    return page('Engineering notes','/blog/',heading('WRITING / INDEX','Engineering notes')+(rows.length?'<div class="rows">'+rows.map(row=>'<a href="'+blogPath(row.slug)+'"><time class="mono">'+validDate(row.published_at)+'</time><div><strong>'+esc(row.title)+'</strong><p>'+esc(row.excerpt)+'</p></div><span class="arr" aria-hidden="true">→</span></a>').join('')+'</div>':'<p>No writing published yet.</p>'));
  }
  if(detail||apiDetail){
    const key=(detail||apiDetail)[1];
    if(key.length>80)return json({error:'Not found'},404);
    if(detail&&!pathname.endsWith('/'))return new Response(null,{status:308,headers:{Location:blogPath(key),...common}});
    const row=await env.DB.prepare("SELECT id,slug,title,excerpt,published_at,tags,markdown,seo_title,seo_description,cover_id,cover_alt FROM posts WHERE slug=? AND status='published'").bind(key).first();
    if(!row)return api?json({error:'Not found'},404):page('Not found',blogPath(key),heading('WRITING','Article not found'),404);
    if(api)return json(mapPost(row));
    const sections=markup(row.markdown);
    const cover=row.cover_id?'<figure class="cover-image"><img src="/media/'+esc(row.cover_id)+'" alt="'+esc(row.cover_alt)+'"></figure>':'';
    return page(row.seo_title||row.title,blogPath(key),heading('ENGINEERING NOTES',row.title,row.excerpt)+cover+'<div class="work-copy">'+sections+'</div>'+await showComments(request,env,row),200,row.seo_description||row.excerpt);
  }
  if(api)return json({error:'Not found'},404);
  return env.ASSETS.fetch(request);
}
export default {async fetch(request,env) {
  try {
    const result=await worker(request,env);
    return request.method==='HEAD'?new Response(null,{status:result.status,headers:result.headers}):result;
  } catch {
    const path=new URL(request.url).pathname;
    if(path==='/admin'||path.startsWith('/admin/'))return json({error:'Administration unavailable'},503);
    if(path==='/work'||path.startsWith('/work/'))return page('Project unavailable','/projects/',heading('PERSONAL WORK','Project temporarily unavailable.'),503);
    return (path.startsWith('/api/')||path==='/mcp'||path==='/mcp/')?json({error:'Content store unavailable'},503):page('Writing unavailable','/blog/',heading('WRITING','Writing is temporarily unavailable.'),503);
  }
}};
