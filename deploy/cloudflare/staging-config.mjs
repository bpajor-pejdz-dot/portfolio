import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const accountPattern=/^[a-f0-9]{32}$/;
const databasePattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const rehearsalUrl=new URL('./wrangler.rehearsal.jsonc',import.meta.url);
export const stagingName='bpajor-portfolio-v2-staging';
export function stagingConfig(rehearsal,{scope,accountId,databaseId}){
  if(scope!=='bpajor-sandbox'||!accountPattern.test(accountId??'')||!databasePattern.test(databaseId??'')){
    throw new Error('Use only the verified bpajor-sandbox account and its dedicated staging D1 IDs.');
  }
  if(rehearsal.workers_dev!==false||rehearsal.preview_urls!==false||rehearsal.main!=='./worker.mjs'||
     rehearsal.assets?.directory!=='../../apps/static-site/out'||rehearsal.assets?.binding!=='ASSETS'||
     !Array.isArray(rehearsal.assets?.run_worker_first)){
    throw new Error('Unexpected rehearsal config. Review the staging template before continuing.');
  }
  // An allowlist, not a spread of the configuration, prevents accidental production settings or secret bindings.
  const {directory,binding,html_handling,not_found_handling,run_worker_first}=rehearsal.assets;
  return {name:stagingName,account_id:accountId,main:rehearsal.main,compatibility_date:rehearsal.compatibility_date,
    workers_dev:true,preview_urls:false,
    assets:{directory,binding,html_handling,not_found_handling,run_worker_first},
    d1_databases:[{binding:'DB',database_name:stagingName,database_id:databaseId,migrations_dir:'./migrations'}]};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [scope,accountId,databaseId,...extra]=process.argv.slice(2);
  if(extra.length)throw new Error('Unexpected arguments.');
  const rehearsal=JSON.parse(await readFile(rehearsalUrl,'utf8'));
  const config=stagingConfig(rehearsal,{scope,accountId,databaseId});
  await writeFile(new URL('./.staging.generated.jsonc',import.meta.url),JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('Prepared local staging config. No Cloudflare calls were made.');
}
