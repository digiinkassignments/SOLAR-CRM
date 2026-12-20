'use strict';
// Tool arguments are proposals, not evidence that a user supplied a value.
// These fields must not be inferred from item defaults or rewritten by a model.
function ground(name,input,message,previous={}){
 const args={...input},text=String(message||'');
 if(['loan_create','loan_update'].includes(name)){
  for(const [key,old]of Object.entries(previous)){
   if(key==='bank_name'||args[key]===undefined||args[key]===old||old===null||typeof old==='object')continue;
   const next=String(args[key]),literal=typeof args[key]==='number'?(text.match(/\d+(?:[.]\d+)?/g)||[]).some(value=>Number(value)===args[key]):text.toLowerCase().includes(next.toLowerCase());
   if(!literal)require('./policy').fail('The proposed '+key.replaceAll('_',' ')+' differs from the validated draft. Provide the exact replacement value, or keep the existing value.');
  }

  const match=text.match(/\bbank(?:[_ ]name)?\b\s*(?:(?:is|=|:)\s*)?(?:"([^"\n]+)"|'([^'\n]+)'|([^,;\n!?]+))/i);
  const supplied=(match?.[1]||match?.[2]||match?.[3]?.replace(/[.]$/, '')||'').trim();
  if(supplied)args.bank_name=supplied;
  else if(previous.bank_name!==undefined)args.bank_name=previous.bank_name;
  else if(args.bank_name!==undefined&&!text.includes(args.bank_name))delete args.bank_name;
 }
 if(name==='stock_in_out'){
  // An incoming movement does not establish that it is a purchase. A reference
  // type must be supplied explicitly, independently of the selected item.
  const types=['PURCHASE','LEAD','PROJECT','ADJUSTMENT','RETURN','DAMAGE'];
  const supplied=types.filter(type=>new RegExp('\\b'+type+'\\b','i').test(text));
  if(supplied.length===1)args.reference_type=supplied[0];
  else if(previous.reference_type!==undefined)args.reference_type=previous.reference_type;
  else delete args.reference_type;
 }
 return args;
}
module.exports={ground};
