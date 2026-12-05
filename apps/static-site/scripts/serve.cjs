const http=require("node:http"), fs=require("node:fs"),path=require("node:path");
const root=path.resolve(process.argv[3] || path.join(__dirname,"../out"));
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".json":"application/json",".jpg":"image/jpeg",".txt":"text/plain; charset=utf-8",".xml":"application/xml"};
http.createServer(async(req,res)=>{
 const json=(status,value)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(value))};
 try{
  const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(pathname==="/api/ask"){
    return json(404, { error: "Not found" });
  }
  if(!["GET","HEAD"].includes(req.method))return json(405,{error:"GET required"});
  let target=path.resolve(root,"."+pathname);
  if(target!==root&&!target.startsWith(root+path.sep))return json(404,{});
  if(fs.statSync(target,{throwIfNoEntry:false})?.isDirectory())target=path.join(target,"index.html");
  const found=fs.statSync(target,{throwIfNoEntry:false})?.isFile();
  if(!found)target=path.join(root,"404.html");
  res.writeHead(found?200:404,{"Content-Type":types[path.extname(target)]||"application/octet-stream"});
  if(req.method==="HEAD")res.end();else fs.createReadStream(target).pipe(res);
 }catch{if(!res.headersSent)json(400,{error:"Invalid request"});else res.end()}
}).listen(Number(process.argv[2]||4173),"127.0.0.1");
