'use strict';
// Preserve the Node fixture exit status even when PowerShell treats expected
// negative-case stderr as a NativeCommandError. No environment values are logged.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const allowed=new Set(['solopsAiApi.mysql.cjs','solopsAiAuth.mysql.cjs','solopsAi.mysql.cjs','solopsAiSecurity.mysql.cjs','solopsAiAttachments.mysql.cjs','solopsAiInitialization.mysql.cjs','solopsAiInventory.mysql.cjs']);
const [fixture,logName]=process.argv.slice(2);
if(!allowed.has(fixture)||!/^[-a-zA-Z0-9_]+\.log$/.test(logName||''))throw Error('Choose an explicitly reviewed isolated fixture and a simple log filename.');
const file=path.join(root,'solar_crm_backend/tests/integration',fixture),log=path.join(root,'.tmp/solops-ai',logName);
fs.mkdirSync(path.dirname(log),{recursive:true});
const out=fs.createWriteStream(log),started=new Date().toISOString();
const child=spawn(process.execPath,[file],{cwd:root,env:process.env,windowsHide:true,stdio:['ignore','pipe','pipe']});
child.stdout.on('data',chunk=>out.write(chunk));child.stderr.on('data',chunk=>out.write(chunk));
child.once('error',error=>{out.write('Fixture startup failed: '+error.message+'\n');});
child.once('close',(code,signal)=>out.end(()=>{
 const result={fixture,started,finished:new Date().toISOString(),exit_code:code,signal:signal||null,log:path.relative(root,log).replaceAll('\\','/'),scope:'Reviewed isolated QA fixture; no environment values logged'};
 fs.writeFileSync(log.replace(/\.log$/,'.status.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));process.exitCode=code===0?0:1;
}));
