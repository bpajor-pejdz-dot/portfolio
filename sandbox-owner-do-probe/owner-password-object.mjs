import {DurableObject} from 'cloudflare:workers';
import {createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';

const params={N:32768,r:8,p:3,maxmem:40*1024*1024};
const format=/^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const pepperPattern=/^[a-f0-9]{64}$/; // Server-side random pepper, not the user's password.
const context='bpajor-owner-password-v1\0';
const utf8=new TextEncoder();
export const passwordOK=p=>typeof p==='string' && p.length<=1024 &&
  [...p].length>=15 && utf8.encode(p).length<=1024;
function derive(password,pepper,salt) {
  const premixed=createHmac('sha256',Buffer.from(pepper,'hex')).update(context).update(password,'utf8').digest();
  return new Promise((ok,fail)=>scrypt(premixed,salt,32,params,(e,k)=>e?fail(e):ok(k)));
}

// Private binding RPC only. Never expose the namespace via a Worker route or generic proxy.
export class OwnerPasswordEngine extends DurableObject {
  #running=false;
  async takeAttempt(kind, client) {
    if(!['login','setup'].includes(kind)||typeof client!=='string'||!/^[a-f0-9]{64}$/.test(client))return false;
    const now=Date.now();
    const sql=this.ctx.storage.sql;
    return this.ctx.storage.transactionSync(()=>{
      sql.exec('CREATE TABLE IF NOT EXISTS auth_attempts (kind TEXT, client TEXT, window INTEGER, n INTEGER, PRIMARY KEY(kind,client))');
      const read=(key)=>sql.exec('SELECT window,n FROM auth_attempts WHERE kind=? AND client=?',kind,key).toArray()[0];
      const global=read('*');
      const window=global&&now-global.window<60000?global.window:now;
      if(global?.window!==window)sql.exec('DELETE FROM auth_attempts WHERE kind=?',kind);
      const n=(key)=>read(key)?.n??0;
      const globalCap=kind==='setup'?4:12;
      const clientCap=kind==='setup'?3:4;
      if(n('*')>=globalCap||n(client)>=clientCap)return false;
      for(const key of ['*',client])sql.exec('INSERT INTO auth_attempts VALUES (?,?,?,1) ON CONFLICT(kind,client) DO UPDATE SET n=n+1',kind,key,window);
      return true;
    });
  }
  async #exclusive(kind,client,run) {
    if(!pepperPattern.test(this.env.OWNER_PASSWORD_PEPPER??''))return {status:'unavailable'};
    if(this.#running)return {status:'busy'};
    this.#running=true;
    try{
      if(!await this.takeAttempt(kind,client))return {status:'limited'};
      return await run(this.env.OWNER_PASSWORD_PEPPER);
    }finally{this.#running=false;}
  }
  async hashPassword(password,client) {
    if(!passwordOK(password))return {status:'invalid'};
    return this.#exclusive('setup',client,async pepper=>{
      const salt=randomBytes(16);
      const hashed=await derive(password,pepper,salt);
      return {status:'ok',record:'scrypt-v1$'+salt.toString('hex')+'$'+hashed.toString('hex')};
    });
  }
  async checkPassword(password,record,client) {
    const m=typeof record==='string'&&format.exec(record);
    if(!m||!passwordOK(password))return {status:'invalid'};
    return this.#exclusive('login',client,async pepper=>{
      const changed=await derive(password,pepper,Buffer.from(m[1],'hex'));
      return {status:timingSafeEqual(changed,Buffer.from(m[2],'hex'))?'ok':'invalid'};
    });
  }
}
