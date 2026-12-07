// Disposable, synthetic-only sandbox entry. Never use as an application Worker.
import {createHash,timingSafeEqual} from 'node:crypto';
import {OwnerPasswordEngine} from './owner-password-object.mjs';

export class SandboxProbeEngine extends OwnerPasswordEngine {
  async claimProbe(){
    return this.ctx.storage.transactionSync(()=>{
      const sql=this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS probe_once (used INTEGER PRIMARY KEY CHECK(used=1))');
      return sql.exec('INSERT INTO probe_once VALUES (1) ON CONFLICT DO NOTHING').rowsWritten===1;
    });
  }
}

const randomHex=/^[a-f0-9]{64}$/;
const sha=s=>createHash('sha256').update(s).digest();
export default {
  async fetch(req,env){
    const auth=req.headers.get('Authorization')??'';
    const token=auth.startsWith('Bearer ')?auth.slice(7):'';
    const notFound=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
    if(req.method!=='POST'||new URL(req.url).pathname!=='/check'||
      !randomHex.test(env.PROBE_TOKEN??'')||!randomHex.test(token)||!timingSafeEqual(sha(token),sha(env.PROBE_TOKEN)))return notFound();
    if(req.body){
      const reader=req.body.getReader();
      const chunk=await reader.read();
      if(!chunk.done){await reader.cancel();return notFound();}
    }
    const result=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
    try{
      const kdf=env.OWNER_KDF.get(env.OWNER_KDF.idFromName('disposable-synthetic-proof'));
      if(!await kdf.claimProbe())return result(409,{status:'already-tested'});
      const client='2'.repeat(64);
      const password='Synthetic sample only: café passphrase for Cloudflare Free';
      const first=await kdf.hashPassword(password,client);
      if(first.status!=='ok')return result(503,{step:'hash',status:first.status});
      const valid=await kdf.checkPassword(password,first.record,client);
      const different=await kdf.checkPassword(password+' wrong',first.record,client);
      const success=valid.status==='ok'&&different.status==='invalid';
      return result(success?200:503,{ok:success,verifiesEqual:valid.status==='ok',rejectsDifferent:different.status==='invalid'});
    }catch{
      return result(503,{ok:false,status:'runtime-error'});
    }
  }
};
