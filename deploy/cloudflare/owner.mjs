const keyPattern=/^[a-f0-9]{64}$/;
const sessionName='__Host-portfolio-owner';
const utf8=new TextEncoder();
const lifetime=15*60;
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const digest=async value=>crypto.subtle.digest('SHA-256',utf8.encode(value));

export function enabledOrigin(env){
  if(!keyPattern.test(env.OWNER_KEY_SHA256??''))return null;
  try {
    const url=new URL(env.OWNER_ORIGIN);
    return url.protocol==='https:'&&url.origin===env.OWNER_ORIGIN?url.origin:null;
  } catch {return null;}
}
export async function boundedForm(request,max) {
  if(request.headers.get('Content-Type')?.toLowerCase().split(';')[0]!=='application/x-www-form-urlencoded'||!request.body)return null;
  const reader=request.body.getReader();
  const chunks=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>max){await reader.cancel();return null;}
    chunks.push(value);
  }
  return new URLSearchParams(await new Blob(chunks).text());
}
const cookie=(value,age)=>sessionName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
export async function readSession(request,env) {
  const token=/(?:^|;\s*)__Host-portfolio-owner=([a-f0-9]{64})(?=;|$)/.exec(request.headers.get('Cookie')??'')?.[1];
  if(!token)return null;
  const hash=hex(await digest(token));
  const row=await env.DB.prepare('SELECT hash FROM sessions WHERE hash=? AND generation=? AND expires>?')
    .bind(hash,env.OWNER_KEY_SHA256,Date.now()).first();
  return row?.hash??null;
}
export async function startSession(request,env) {
  const key=(await boundedForm(request,512))?.get('key')??'';
  if(!keyPattern.test(key))return null;
  const expected=Uint8Array.from(env.OWNER_KEY_SHA256.match(/../g),part=>parseInt(part,16));
  if(!crypto.subtle.timingSafeEqual(await digest(key),expected))return null;
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const now=Date.now();
  // One owner session at a time; a new login revokes the previous one.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('INSERT INTO sessions (hash,expires,generation) VALUES (?,?,?)')
      .bind(hex(await digest(token)),now+lifetime*1000,env.OWNER_KEY_SHA256)
  ]);
  return cookie(token,lifetime);
}
export async function endSession(env,session) {
  await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(session).run();
  return cookie('',0);
}
