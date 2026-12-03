import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp,validateInput} from '../server.mjs';
const image = 'data:image/jpeg;base64,YWJj';
async function run(options,fn) {
 const server=createApp(options); await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { await new Promise(resolve=>server.close(resolve)); }
}
const post = body => ({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
test('validates image formats, counts and text',()=>{
 assert.ok(validateInput({text:'',images:[image]}));
 assert.ok(validateInput({text:'What is the past tense of go?',images:[]}));
 for(const body of [{text:'',images:[]},{text:'',images:['https://example.com/image.jpg']},{text:'',images:Array(7).fill(image)},{text:'a'.repeat(12001),images:[]}]) assert.equal(validateInput(body),false);
});
test('protects config files and requires app password',async()=>{
 await run({env:{OPENAI_API_KEY:'secret',APP_PASSWORD:'private'}},async base=>{
  assert.equal((await fetch(base+'/.env')).status,404);
  assert.equal((await fetch(base+'/api/status')).status,401);
  const r=await fetch(base+'/api/status',{headers:{'x-app-password':'private'}});
  const body=await r.json(); assert.equal(body.configured,true); assert.ok(!JSON.stringify(body).includes('secret'));
  assert.equal((await fetch(base+'/api/solve',{...post({text:'hello',images:[]}),headers:{'x-app-password':'private',origin:'https://other.example'}})).status,403);
 });
});
test('missing key is actionable and static app is served',async()=>{
 await run({env:{}},async base=>{
  assert.equal((await fetch(base+'/api/solve',post({text:'hello',images:[]}))).status,503);
  for(const file of ['/','/app.js','/styles.css','/manifest.webmanifest','/sw.js','/icon-192.png','/icon-512.png']) assert.equal((await fetch(base+file)).status,200);
 });
});
test('sends image and reasoning, returns structured answers and enforces limit',async()=>{
 let calls=0;
 await run({env:{OPENAI_API_KEY:'secret',MAX_REQUESTS:'1'},fetchImpl:async(url,options)=>{
  calls++; assert.equal(url,'https://api.openai.com/v1/responses'); const body=JSON.parse(options.body);
  assert.equal(body.store,false); assert.equal(body.reasoning.effort,'high'); assert.equal(body.input[0].content.find(item => item.type === 'input_image').image_url,image);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({questions:[{number:'1',question:'Past of go?',answer:'went',explanation:'Pasado irregular.',needs_more_info:false,missing_info:''}],note:''})}]}],usage:{total_tokens:100}});
 }},async base=>{
  const r=await fetch(base+'/api/solve',post({text:'Resolve',images:[image]})); assert.equal(r.status,200);
  const body=await r.json(); assert.equal(body.questions[0].answer,'went'); assert.equal(body.usage.total_tokens,100);
  assert.equal((await fetch(base+'/api/solve',post({text:'again',images:[]}))).status,429); assert.equal(calls,1);
 });
});
test('incomplete outputs do not appear as successful answers',async()=>{
 await run({env:{OPENAI_API_KEY:'secret'},fetchImpl:async()=>Response.json({status:'incomplete',output:[]})},async base=>{
  assert.equal((await fetch(base+'/api/solve',post({text:'question',images:[]}))).status,502);
 });
});

test('Vercel requires a configured app password',async()=>{
 await run({env:{VERCEL:'1',OPENAI_API_KEY:'secret'}},async base=>{
  const r=await fetch(base+'/api/solve',post({text:'question',images:[]}));
  assert.equal(r.status,503); assert.match((await r.json()).error,/APP_PASSWORD/);
 });
});
test('cloud status does not advertise a global request counter',async()=>{
 await run({env:{VERCEL:'1',APP_PASSWORD:'private',OPENAI_API_KEY:'secret'}},async base=>{
  const r=await fetch(base+'/api/status',{headers:{'x-app-password':'private'}});
  const body=await r.json(); assert.equal(body.limit,null); assert.equal(body.used,null);
 });
});
test('oversized upload is rejected before contacting OpenAI',async()=>{
 let called=false;
 await run({env:{OPENAI_API_KEY:'secret'},fetchImpl:async()=>{called=true;}},async base=>{
  const r=await fetch(base+'/api/solve',post({text:'question',images:['data:image/jpeg;base64,'+'A'.repeat(4_000_000)]}));
  assert.equal(r.status,413); assert.equal(called,false);
 });
});
test('Vercel parsed body is supported without reading the request stream',async()=>{
 const {createHandler}=await import('../server.mjs');
 let result;
 const handler=createHandler({env:{VERCEL:'1',APP_PASSWORD:'private',OPENAI_API_KEY:'secret'},fetchImpl:async()=>Response.json({status:'completed',output:[{content:[{type:'output_text',text:'{"questions":[],"note":"No questions"}'}]}]})});
 const req={url:'/api/solve',method:'POST',headers:{host:'example.vercel.app',origin:'https://example.vercel.app','x-app-password':'private'},body:{text:'hello',images:[image]}};
 const res={setHeader(){},writeHead(code){this.status=code;},end(body){result=JSON.parse(body);}};
 await handler(req,res); assert.equal(res.status,200); assert.equal(result.note,'No questions');
});

test('guide content is validated',()=>{
 assert.ok(validateInput({text:'question',images:[],guide:'My guide'}));
 assert.equal(validateInput({text:'question',images:[],guide:12}),false);
 assert.equal(validateInput({text:'question',images:[],guide:'x'.repeat(60001)}),false);
});
test('guide is sent as reference and guide citations must exist literally',async()=>{
 for(const [quote,status] of [['Go becomes went.',200],['Invented quote.',502],['',502]]) {
  await run({env:{OPENAI_API_KEY:'secret'},fetchImpl:async(url,options)=>{
   const body=JSON.parse(options.body);
   assert.match(body.input[0].content[0].text,/Go becomes went\./);
   assert.match(body.instructions,/source=model/);
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({questions:[{number:'1',question:'Past of go?',answer:'went',explanation:'Pasado irregular.',needs_more_info:false,missing_info:'',source:'guide',guide_quote:quote}],note:''})}]}]});
  }},async base=>{
   const r=await fetch(base+'/api/solve',post({text:'Past of go?',images:[],guide:'Go becomes went.'})); assert.equal(r.status,status);
  });
 }
});

test('included public speaking guide is used automatically when no custom guide is sent',async()=>{
 let called=false;
 await run({env:{OPENAI_API_KEY:'secret'},fetchImpl:async(url,options)=>{
  called=true; const body=JSON.parse(options.body);
  assert.match(body.input[0].content[0].text,/CHAPTER 17 – Methods of Persuasion/);
  assert.match(body.input[0].content[0].text,/Initial Credibility/);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({questions:[{number:'1',question:'What is logos?',answer:'Logic and evidence',explanation:'La guía define logos como lógica y evidencia.',needs_more_info:false,missing_info:'',source:'guide',guide_quote:'Logic and evidence'}],note:''})}]}]});
 }},async base=>{
  const r=await fetch(base+'/api/solve',post({text:'What is logos?',images:[],guide:''}));
  assert.equal(r.status,200); assert.equal((await r.json()).questions[0].source,'guide'); assert.equal(called,true);
  assert.equal((await fetch(base+'/data/default-guide.mjs')).status,404);
 });
});

test('invalid key characters are caught before calling OpenAI',async()=>{
 await run({env:{OPENAI_API_KEY:'sk-invalid\u200b'},fetchImpl:async()=>{throw new Error('must not call');}},async base=>{
  const r=await fetch(base+'/api/solve',post({text:'question',images:[]}));
  assert.equal(r.status,503); assert.equal((await r.json()).code,'INVALID_API_KEY_FORMAT');
 });
});
test('distinguishes server network failures from malformed model responses',async()=>{
 for(const [fetchImpl,code] of [[async()=>{throw new TypeError('fetch failed');},'UPSTREAM_CONNECTION'],[async()=>Response.json({status:'completed',output:[]}), 'INVALID_MODEL_RESPONSE']]) {
  await run({env:{OPENAI_API_KEY:'secret'},fetchImpl},async base=>{
   const r=await fetch(base+'/api/solve',post({text:'question',images:[]})); assert.equal(r.status,502); assert.equal((await r.json()).code,code);
  });
 }
});
