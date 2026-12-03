import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import ts from 'typescript';
const raw=fs.readFileSync(new URL('../src/api.ts',import.meta.url),'utf8').replaceAll('import.meta.env.BASE_URL','"/christmas-gift-clues/"');
const source=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const url='https://script.google.com/macros/s/test-deployment/exec';
const json=value=>Response.json(value);
function api(fetch){const context={exports:{},fetch,Headers,Response,AbortController,setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(source,context);return context.exports;}
test('temporary Google failure rejects instead of reporting unsupported names, and retry succeeds',async()=>{
 let fail=true;
 const client=api(async address=>{if(address.endsWith('config.json'))return json({scriptUrl:url});if(fail)throw new TypeError('temporary network failure');return json({ready:true,features:{participantNames:true}});});
 await assert.rejects(client.participantNamesSupported());
 fail=false;assert.equal(await client.participantNamesSupported(),true);
});
test('failed configuration is fetched again when connection is retried',async()=>{
 let calls=0;
 const client=api(async()=>{if(++calls===1)throw new TypeError('offline');return json({scriptUrl:url});});
 await assert.rejects(client.backendConfigured());assert.equal(await client.backendConfigured(),true);assert.equal(calls,2);
});
test('only a valid successful backend reply can report unsupported names',async()=>{
 const supported=api(async address=>address.endsWith('config.json')?json({scriptUrl:url}):json({ready:true,features:{participantNames:false}}));
 assert.equal(await supported.participantNamesSupported(),false);
 const unavailable=api(async address=>address.endsWith('config.json')?json({scriptUrl:url}):new Response('Unavailable',{status:503}));
 await assert.rejects(unavailable.participantNamesSupported());
});
