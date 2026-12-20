'use strict';
const source=require('../../services/solopsAi/registry'),definitions={};
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false}),array=(items,maxItems=50)=>({type:'array',items,maxItems});
function add(name,description,category,method,path,properties={},required=[],options={}){const params=[...path.matchAll(/:(\w+)/g)].map(m=>m[1]);definitions[name]={name,description,category,method,path,risk:'read',parameters:object({...Object.fromEntries(params.map(k=>[k,source.ID])),...properties},[...params,...required]),query:method==='GET'?Object.keys(properties):[],body:method==='GET'?[]:Object.keys(properties),...options};}
function write(...args){add(...args);Object.assign(definitions[args[0]],{risk:'write',confirmation:true});}
require('../../services/solopsAi/finalCompletionTools')({...source,add,write,BOOL:{type:'boolean'},AM:['admin','manager'],SALES:['admin','manager','sales'],object,array});
module.exports=definitions;
