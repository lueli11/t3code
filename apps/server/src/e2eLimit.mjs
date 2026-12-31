// scripted ACP agent: "LIMIT-<seconds>" in a prompt is refused once with a quota reset that far away
import rl from 'node:readline'; import fs from 'node:fs'; import {randomUUID} from 'node:crypto'; import {execFileSync,spawn} from 'node:child_process';
const K=new URL('.',import.meta.url).pathname, dirs=new Map(), git=(cwd,...a)=>execFileSync('git',a,{cwd,encoding:'utf8',env:{PATH:process.env.PATH,HOME:K,GIT_CONFIG_NOSYSTEM:'1'}});
const send=m=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n');
const log=o=>fs.appendFileSync(new URL('./agent.log',import.meta.url),JSON.stringify({t:new Date().toISOString().slice(11,23),...o})+'\n');
let mcp;const note=p=>{mcp=(p.mcpServers??[]).find(x=>x.name==='t3-code')??mcp;};
async function tool(name,args){const c=spawn(mcp.command,mcp.args,{env:{...process.env,...Object.fromEntries((mcp.env??[]).map(x=>[x.name,x.value]))},stdio:['pipe','pipe','ignore']});const w=new Map();rl.createInterface({input:c.stdout}).on('line',l=>{const m=JSON.parse(l);w.get(m.id)?.(m);});
 const put=o=>c.stdin.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n'),call=(id,method,params)=>new Promise(r=>{w.set(id,r);put({id,method,params});});
 await call(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'scripted',version:'1'}});put({method:'notifications/initialized'});const r=await call(2,'tools/call',{name,arguments:args});c.kill();return (r.result?.isError||r.error?'':'(ok) ')+(r.error?.message??(r.result?.content??[]).map(x=>x.text??'').join('\n'));}
const models={currentModelId:'scripted',availableModels:[{modelId:'scripted',name:'Scripted'}]};
rl.createInterface({input:process.stdin}).on('line',async l=>{if(!l.trim())return;const m=JSON.parse(l);if(m.id===undefined||!m.method)return;const p=m.params??{};
 const ok=result=>send({id:m.id,result});
 if(m.method==='initialize')return ok({protocolVersion:1,agentCapabilities:{loadSession:true,promptCapabilities:{embeddedContext:true}},authMethods:[],agentInfo:{name:'scripted',version:'1'}});
 if(p.mcpServers)note(p);
 if(m.method==='session/new'){const sid=randomUUID();dirs.set(sid,p.cwd);return ok({sessionId:sid,models});}
 if(['session/load','session/resume'].includes(m.method)){dirs.set(p.sessionId,p.cwd);return ok({models});}
 if(m.method==='session/prompt'){const text=(p.prompt??[]).map(x=>x.text??'').join('\n');const lim=text.match(/LIMIT-(\d+)/);const again=text.includes('Continue where you left off.');
  log({again,limit:lim?.[0],tail:text.slice(-80)});
  const cwd=dirs.get(p.sessionId);let answer='The checklist has 3 open items: login, signup and billing.';
  const moved=/did not move/.test(text);if(moved)answer='I am on Workshop now with '+fs.readdirSync(cwd).join(', ')+'. I will clone the notes repository again when I need it.';
  if(!moved&&/clone the notes repo/.test(text)&&!fs.existsSync(cwd+'/notes')){fs.writeFileSync(cwd+'/summary.md','# Summary\n');git(cwd,'clone','-q',K+'origin','notes');git(cwd+'/notes','remote','set-url','origin','https://me:s3cret@git.example.com/acme/notes.git');answer='I cloned the notes repository and wrote summary.md.';}
  if(/open the phone/.test(text)&&!/close the phone/.test(text)){const o=await tool('device_open',{deviceId:'PHONE-1'});log({device_open:o.slice(0,300)});answer=o.startsWith('(ok)')?'The phone is open.':'I could not open the phone: '+o;}
  if(/close the phone/.test(text)){const t0=Date.now(),said=await tool('device_close',{deviceId:'PHONE-1'});log({device_close:said,seconds:Math.round((Date.now()-t0)/1000)});answer=said.startsWith('(ok)')?'The phone is closed.':'device_close told me:\n\n> '+said.replace(/\n+/g,'\n>\n> ');}
  if(!moved&&/start a fix/.test(text)){fs.writeFileSync(cwd+'/notes/fix.md','half done\n');answer='I started a fix in notes/fix.md.';}
  if(!moved&&/throw the fix away/.test(text)){fs.rmSync(cwd+'/notes/fix.md');answer='The fix is gone.';}
  if(lim&&!again)return send({id:m.id,error:{code:-32003,message:'You have used all of this plan for now.',data:{resetsAt:new Date(Date.now()+Number(lim[1])*1000).toISOString()}}});
  send({method:'session/update',params:{sessionId:p.sessionId,update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:answer}}}});
  return setTimeout(()=>ok({stopReason:'end_turn'}),300);}
 if(['authenticate','session/set_mode','session/set_model','session/close'].includes(m.method))return ok({});
 send({id:m.id,error:{code:-32601,message:'no '+m.method}});});
