'use strict';
// Explicit local image selection only. Reuse source image decoding/reencoding;
// never send uploaded bytes, paths or names to the provider.
const router=require('express').Router(),multer=require('multer');
const policy=require('../services/solopsAi/policy');
const parse=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1,fields:0}}).single('file');
router.post('/:kind',async(req,res)=>{
 try{
  const kind=req.params.kind;if(!['profile_photo','company_logo','marketing_image'].includes(kind))policy.fail('Choose a supported image destination.',404);
  policy.authorise(req,{name:'local_brand_image',category:'overview',roles:kind!=='profile_photo'?['admin']:require('../services/solopsAi/registry').ALL,risk:'write'},await require('../services/solopsAi/store').config(req.db));
  if(kind==='marketing_image'&&req.query.public!=='1')policy.fail('Confirm that this image is intended for public campaign use.',400);
  parse(req,res,async error=>{try{
   if(error||!req.file?.size)policy.fail('Choose one non-empty JPG, PNG or WebP up to 2 MB.',400);
   const type=require('./surveyDocuments').fileType(req.file.buffer);if(!type||type[0]==='pdf')policy.fail('Choose an actual JPG, PNG or WebP image.',400);
   const port=Number(req.socket?.localPort||process.env.PORT||5000);if(!Number.isInteger(port)||port<1||port>65535)policy.fail('CRM image service unavailable.',503);
   const form=new FormData();form.append(kind==='company_logo'?'company_logo':kind==='marketing_image'?'image':'profile_image',new Blob([req.file.buffer],{type:type[1]}),'selected-image.'+type[0]);
   const encoded=new Request('http://localhost',{method:'POST',body:form});
   const bytes=Buffer.from(await encoded.arrayBuffer());
   // node:http preserves the authenticated tenant Host during loopback re-entry.
   const response=await new Promise((resolve,reject)=>{const call=require('node:http').request({hostname:'127.0.0.1',port,path:'/api/'+(kind==='company_logo'?'settings/logo':kind==='marketing_image'?'integrations/aisensy/media':'profile/photo'),method:kind==='marketing_image'?'POST':'PUT',headers:{Authorization:req.headers.authorization,Host:req.headers.host,'Content-Type':encoded.headers.get('content-type'),'Content-Length':bytes.length,...(req.headers.origin?{Origin:req.headers.origin}:{})}},incoming=>{const chunks=[];let size=0;incoming.on('data',chunk=>{size+=chunk.length;if(size>65536)call.destroy(new Error('Oversized image response'));else chunks.push(chunk);});incoming.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:incoming.statusCode})));incoming.on('error',reject);});call.setTimeout(20000,()=>call.destroy(new Error('Image service timeout')));call.on('error',reject);call.end(bytes);});
   const body=await response.json();if(!response.ok||body.success===false)policy.fail('The source CRM did not apply this image. Check your role and the original image settings.',response.status>=400&&response.status<500?response.status:502);
   let publicImage;
   if(kind==='marketing_image'){const url=new URL(body.data?.url||'');if(url.protocol!=='https:'||url.hostname!==req.hostname||url.search||url.hash||!new RegExp('^/uploads/aisensy/'+Number(req.clientInfo.id)+'/[a-f0-9-]{36}[.]jpg$').test(url.pathname))policy.fail('The CRM image URL could not be verified.',502);publicImage=url.href;}
   res.set('Cache-Control','private, no-store').json({success:true,data:{updated:true,target:kind,...(publicImage?{public_image_url:publicImage}:{})}});
  }catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'Image result could not be verified. Check the current image before retrying.'});}});
 }catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'Image access could not be verified.'});}
});
module.exports=router;
