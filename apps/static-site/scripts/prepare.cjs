const fs = require("node:fs");
const {createHash}=require("node:crypto");
const {getPosts}=require("./posts");
const {sectionAnchor}=require("./search-core");
const {isEditorialApprovalCurrent: approved}=require("./editorial-approvals.cjs");
const registry=require("../content/editorial-approvals.json");
const base="https://bpajor.dev";
const preview=process.env.PRIVATE_UX_REVIEW==="1";
const release=process.env.PORTFOLIO_RELEASE==="1";
const indexable=process.env.PORTFOLIO_INDEX==="1";
const dynamicWriting=process.env.PORTFOLIO_DYNAMIC_WRITING==="1";
if(dynamicWriting&&!release) throw new Error("Dynamic writing requires the reviewed release");
if(indexable&&!release) throw new Error("Indexing is only available to the approved release");
if(preview&&release) throw new Error("Choose private replay or the public-content release, not both");
if(release){
  const approval=require("../content/first-release.json");
  const path=require("node:path");
  for(const [file,hash] of Object.entries(approval.files)){
    const bytes=fs.readFileSync(path.resolve(__dirname,"..",file));
    if(createHash("sha256").update(bytes).digest("hex")!==hash) throw new Error("Release content differs from the reviewed snapshot: "+file);
  }
}
const records=[];
const withdrawn=new Set(require("../content/withdrawn.json"));
const identifiers=new Set();
function add(id,path,title,text,extra={}) {
  const identifier=path+"#"+id;
  if(withdrawn.has(path)||withdrawn.has(identifier)) return;
  if(!id||identifiers.has(identifier)) throw new Error("Invalid or duplicate source: "+identifier);
  identifiers.add(identifier);
  records.push({id,path,title,text,url:base+path+"#"+id,status:"approved",...extra});
}
for(const [field,value,path] of [["name","Błażej Pajor","/"],["role","Software Agentic Engineer","/"],["email","blazej.pajor@gmail.com","/contact/"]]) {
  if(!(release&&field==="role") && approved(registry,"profile",field,value)) add(field,path,field==="email"?"Contact":field,value);
}
const paths={"https://github.com/bpajor/pay-man-sys":"pay-management-system","https://github.com/bpajor/PolElections2023-rest-api":"pol-elections-2023-rest-api"};
for(const card of require("../content/projects.json")) {
  if(paths[card.url] && approved(registry,"projects",card.url,card)) add("source","/projects/"+paths[card.url]+"/",card.title,card.summary,{source:card.url,linkText:card.linkText});
}
for(const p of dynamicWriting ? [] : getPosts()){
  const {slug,sections, ...meta}=p;
  const verified={...meta,updatedAt:meta.updatedAt??null,sections:sections.map(s=>({heading:s.heading,anchor:sectionAnchor(s.heading),text:s.body,html:s.html}))};
  if(!approved(registry,"articles",slug,verified)) continue;
  for(const section of verified.sections) add(section.anchor,"/blog/"+slug+"/",section.heading,section.text,{article:p.title,date:p.publishedAt});
}
const pathsAll=[...new Set(["/","/projects/","/blog/","/contact/","/search/",...records.map(r=>r.path)])];
if(release) pathsAll.push("/about/");
const manifest={version:createHash("sha256").update(JSON.stringify(records)).digest("hex"),paths:pathsAll,records};
fs.writeFileSync("public/content-manifest.json",JSON.stringify(manifest));
fs.writeFileSync("public/llms.txt",records.map(r=>r.title+" — "+r.text+" "+r.url).join("\n"));
fs.writeFileSync("public/sitemap.xml",'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pathsAll.filter(p=>p!=="/about/"||release).map(p=>'<url><loc>'+base+p+'</loc></url>').join("")+"</urlset>");
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;");
const posts=records.filter((r,i,a)=>r.article && a.findIndex(x=>x.path===r.path)===i);
fs.writeFileSync("public/rss.xml",'<rss version="2.0"><channel><title>Błażej Pajor</title><link>'+base+'</link><description>Writing</description>'+posts.map(p=>'<item><title>'+escape(p.article)+'</title><link>'+base+p.path+'</link><guid>'+base+p.path+'</guid></item>').join("")+"</channel></rss>");
fs.writeFileSync("public/robots.txt",indexable ? "User-agent: *\nAllow: /\nSitemap: "+base+"/sitemap.xml\n" : "User-agent: *\nDisallow: /\n");
