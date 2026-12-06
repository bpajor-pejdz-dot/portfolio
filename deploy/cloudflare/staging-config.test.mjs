import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {stagingConfig,stagingName} from './staging-config.mjs';
const rehearsal=JSON.parse(await readFile(new URL('./wrangler.rehearsal.jsonc',import.meta.url),'utf8'));
const ids={scope:'bpajor-sandbox',accountId:'a'.repeat(32),databaseId:'11111111-2222-4333-a444-555555555555'};
test('staging config only exposes the dedicated workers.dev service, with one D1 binding',()=>{
  const noisy={...rehearsal,assets:{...rehearsal.assets,extra:'ignored'},vars:{OWNER_KEY_SHA256:'placeholder'},routes:['bpajor.dev/*']};
  const config=stagingConfig(noisy,ids);
  assert.equal(config.name,stagingName);
  assert.equal(config.account_id,ids.accountId);
  assert.equal(config.workers_dev,true);
  assert.equal(config.preview_urls,false);
  assert.deepEqual(config.d1_databases,[{binding:'DB',database_name:stagingName,database_id:ids.databaseId,migrations_dir:'./migrations'}]);
  for(const key of ['vars','routes','triggers','limits','env'])assert(!Object.hasOwn(config,key));
  assert(!Object.hasOwn(config.assets,'extra'));
});
test('refuses the wrong scope, malformed IDs or unexpected rehearsal entrypoint',()=>{
  for(const input of [{scope:'production'},{accountId:'production'},{databaseId:'invalid'}]){
    assert.throws(()=>stagingConfig(rehearsal,{...ids,...input}));
  }
  for(const delta of [{workers_dev:true},{preview_urls:true},{main:'./production.mjs'}]){
    assert.throws(()=>stagingConfig({...rehearsal,...delta},ids));
  }
});
