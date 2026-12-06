import manifest from '../../apps/static-site/out/content-manifest.json';
import release from '../../apps/static-site/content/first-release.json';
import {publishedProjects} from './projects.mjs';

const versions=['2025-11-25','2025-06-18','2025-03-26'];
const hex=/^[a-f0-9]{64}$/;
const slug=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
const encoded=new TextEncoder();
const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{...headers,...extra}});
const unauthorized=()=>json({error:'Bearer token required'},401,{'WWW-Authenticate':'Bearer'});
const error=(id,code,message,status=200)=>json({jsonrpc:'2.0',id,error:{code,message}},status);
const ok=(id,result)=>json({jsonrpc:'2.0',id,result});
const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const sourceByPath=new Map(manifest.records.filter(row=>row.source&&row.status==='approved').map(row=>[row.path,row.source]));
const profile=Object.freeze({
  fullName:manifest.records.find(row=>row.id==='name'&&row.status==='approved')?.text??'',
  headline:release.role,
  shortBio:release.lead,
  email:manifest.records.find(row=>row.id==='email'&&row.status==='approved')?.text??'',
  url:'https://bpajor.dev/about/'
});
const canonical='https://bpajor.dev';
const tool=(name,description,props={},required=[])=>({name,description,inputSchema:{type:'object',properties:props,required,additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}});
const slugProps={slug:{type:'string',minLength:1,maxLength:80}};
const tools=[
  tool('get_profile','Return the approved public portfolio profile.'),
  tool('list_projects','List public portfolio projects.'),
  tool('get_project','Return a public project by slug.',slugProps,['slug']),
  tool('list_blog_posts','List published article titles and summaries.'),
  tool('get_blog_post','Return a published article by slug.',slugProps,['slug']),
  tool('search_content','Search public profile, project titles and summaries, and published article titles and summaries.',{query:{type:'string',minLength:1,maxLength:160},limit:{type:'integer',minimum:1,maximum:20}},['query']),
  tool('get_site_context','Return the public profile, projects, and up to five recent published articles.')
];
const toolByName=new Map(tools.map(item=>[item.name,item]));
const articleFields='id,slug,title,excerpt,published_at,tags';
const projects=async db=>(await publishedProjects(db)).map(entry=>({
  slug:entry.path.split('/')[2],title:entry.title,summary:entry.summary,url:canonical+entry.path,
  ...(sourceByPath.has(entry.path)?{repoUrl:sourceByPath.get(entry.path)}:entry.source?{sourceUrl:entry.source}:{})
}));
const publicPost=row=>({id:row.id,slug:row.slug,title:row.title,excerpt:row.excerpt,url:canonical+'/blog/'+row.slug+'/',
  status:'published',publishedAt:row.published_at,tags:JSON.parse(row.tags),
  ...(row.markdown===undefined?{}:{contentMarkdown:row.markdown,seoTitle:row.seo_title,seoDescription:row.seo_description})
});
const posts=async (db,limit=50)=>(await db.prepare("SELECT "+articleFields+" FROM posts WHERE status='published' ORDER BY published_at DESC,slug LIMIT ?").bind(limit).all()).results.map(publicPost);
const textResult=value=>({content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value});
const toolError=text=>({content:[{type:'text',text}],isError:true});

function configuredOrigin(env){
  if(!hex.test(env.MCP_READ_KEY_SHA256??'')||env.MCP_READ_KEY_SHA256===env.OWNER_KEY_SHA256)return '';
  try{
    const url=new URL(env.MCP_ORIGIN);
    return url.protocol==='https:'&&url.origin===env.MCP_ORIGIN?url.origin:'';
  }catch{return '';}
}
async function validToken(request,expected){
  const key=/^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('Authorization')??'')?.[1];
  if(!key||!hex.test(key))return false;
  const bytes=Uint8Array.from(expected.match(/../g),part=>parseInt(part,16));
  return crypto.subtle.timingSafeEqual(await crypto.subtle.digest('SHA-256',encoded.encode(key)),bytes);
}
async function readJson(request){
  const reader=request.body?.getReader();
  if(!reader)return {error:'Missing JSON body',code:-32700,status:400};
  const chunks=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>8192){
      await reader.cancel();
      return {error:'JSON body too large',code:-32600,status:413};
    }
    chunks.push(value);
  }
  try{
    const raw=await new Blob(chunks).arrayBuffer();
    return {value:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))};
  }catch{return {error:'Invalid JSON',code:-32700,status:400};}
}
function validArgs(spec,args){
  if(!record(args))return false;
  const {properties,required}=spec.inputSchema;
  if(required.some(name=>!own(args,name)))return false;
  return Object.entries(args).every(([name,value])=>{
    if(!own(properties,name))return false;
    if(name==='limit')return Number.isInteger(value)&&value>=1&&value<=20;
    return typeof value==='string'&&value.trim().length>0&&value.length<=properties[name].maxLength&&(name!=='slug'||slug.test(value));
  });
}
async function call(name,args,db){
  switch(name){
    case 'get_profile': return textResult(profile);
    case 'list_projects': return textResult({projects:await projects(db)});
    case 'get_project': {
      const row=(await projects(db)).find(p=>p.slug===args.slug);
      return row?textResult(row):toolError('Public project not found.');
    }
    case 'list_blog_posts': return textResult({posts:await posts(db)});
    case 'get_blog_post': {
      const row=await db.prepare("SELECT "+articleFields+",markdown,seo_title,seo_description FROM posts WHERE slug=? AND status='published'").bind(args.slug).first();
      return row?textResult(publicPost(row)):toolError('Published article not found.');
    }
    case 'search_content': {
      const query=args.query.trim().toLowerCase(),limit=args.limit??8;
      const candidates=[
        {type:'profile',title:profile.fullName,snippet:profile.headline+' — '+profile.shortBio,url:profile.url},
        ...(await projects(db)).map(row=>({type:'project',slug:row.slug,title:row.title,snippet:row.summary,url:row.url})),
        ...(await posts(db)).map(row=>({type:'post',slug:row.slug,title:row.title,snippet:row.excerpt,url:row.url}))
      ];
      return textResult({results:candidates.filter(row=>(row.title+' '+row.snippet).toLowerCase().includes(query)).slice(0,limit)});
    }
    case 'get_site_context': return textResult({profile,projects:await projects(db),latestPosts:await posts(db,5),
      allowedTools:tools.map(t=>t.name),securityNotes:['This endpoint only exposes reviewed public content and published articles.']});
  }
}

export async function mcp(request,env){
  const allowed=configuredOrigin(env);
  const suppliedOrigin=request.headers.get('Origin');
  if(suppliedOrigin!==null&&suppliedOrigin!==allowed)return json({error:'Invalid request origin'},403);
  if(!allowed||new URL(request.url).origin!==allowed||!await validToken(request,env.MCP_READ_KEY_SHA256))return unauthorized();
  if(request.method!=='POST')return json({error:'No streaming endpoint; use POST'},405,{Allow:'POST'});
  if(!env.DB)return json({error:'Content store unavailable'},503);
  const accept=(request.headers.get('Accept')??'').toLowerCase().split(',').map(part=>part.trim().split(';')[0]);
  if(!accept.includes('application/json')||!accept.includes('text/event-stream'))return error(null,-32600,'Accept both application/json and text/event-stream',406);
  if(request.headers.get('Content-Type')?.toLowerCase().split(';')[0].trim()!=='application/json')return error(null,-32600,'Expected application/json',415);
  const protocol=request.headers.get('MCP-Protocol-Version');
  if(protocol!==null&&!versions.includes(protocol))return error(null,-32600,'Unsupported protocol version',400);
  const parsed=await readJson(request);
  if(parsed.error)return error(null,parsed.code,parsed.error,parsed.status);
  const msg=parsed.value;
  if(!record(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(null,-32600,'Invalid request',400);
  if(!own(msg,'id')){
    if(!['notifications/initialized','notifications/cancelled'].includes(msg.method))return new Response(null,{status:400,headers});
    return new Response(null,{status:202,headers});
  }
  const {id,method,params}=msg;
  if(typeof id!=='string'&&!Number.isSafeInteger(id))return error(null,-32600,'Invalid request id',400);
  if(params!==undefined&&!record(params))return error(id,-32602,'Invalid params');
  if(method==='initialize'){
    if(typeof params?.protocolVersion!=='string'||!record(params.capabilities)||!record(params.clientInfo)||
       typeof params.clientInfo.name!=='string'||typeof params.clientInfo.version!=='string')return error(id,-32602,'Invalid initialization params');
    return ok(id,{protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],
      capabilities:{tools:{}},serverInfo:{name:'bpajor-portfolio',version:'2.0.0'}});
  }
  if(method==='ping')return ok(id,{});
  if(method==='tools/list')return params?.cursor?error(id,-32602,'Unknown cursor'):ok(id,{tools});
  if(method!=='tools/call')return error(id,-32601,'Method not found');
  const spec=toolByName.get(params?.name);
  if(!spec)return error(id,-32602,'Unknown tool');
  const args=params?.arguments===undefined?{}:params.arguments;
  if(!validArgs(spec,args))return error(id,-32602,'Invalid tool arguments');
  try{return ok(id,await call(spec.name,args,env.DB));}
  catch{return error(id,-32603,'Content store unavailable');}
}
