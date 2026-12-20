'use strict';
const crypto = require('node:crypto');
const fail = (message, status = 400) => { throw Object.assign(Error(message), { status }); };
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
const hash = value => crypto.createHash('sha256').update(canonical(value)).digest('hex');
const privateKey = /password|secret|token|authorization|cookie|api.?key|account.?number|aadhaar|aadhar|pan.?number|ifsc|refresh.?hash|bank.?account|private.?key|public.?token/i;
function redact(value, depth = 0) {
  if (depth > 9) return '[bounded]';
  if (typeof value === 'string') {
    let text = value.slice(0, 5000).replace(/(?:Bearer\s+\S+|AIza[\w-]{20,}|EAA[\w-]{30,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)/g, '[redacted]');
    text=text.replace(/\b(?:password|api[_ -]?key|secret|access[_ -]?token|authorization)\s*[:=]\s*[^\s,;]+/gi,'[redacted credential]');
    text=text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g,'[redacted PAN]').replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g,'[redacted IFSC]').replace(/\b(?:aadhaar|aadhar|bank\s*account|account\s*(?:number|no\.?))\s*[:=#-]?\s*[0-9][0-9 \-]{7,22}[0-9]/gi,'[redacted financial identifier]');
    for (const key of ['GEMINI_API_KEY', 'JWT_SECRET', 'DB_PASSWORD', 'SMTP_PASSWORD']) {
      const secret = process.env[key];
      if (secret?.length >= 6) text = text.split(secret).join('[redacted]');
    }
    return text;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map(v => redact(v, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k]) => !privateKey.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k)).slice(0, 100).map(([k,v]) => [k, redact(v,depth+1)]));
  return value;
}
function bounded(value,max=24000){const result=redact(value);return JSON.stringify(result).length<=max?result:{truncated:true,message:'The authorised response exceeds the AI data limit. Narrow the query or use the original workspace.'};}
function validate(schema, value, at = 'arguments', partial = false) {
  if (schema.type === 'object') {
    if (!value || Array.isArray(value) || typeof value !== 'object') fail(at + ' must contain named fields.');
    const unknown = Object.keys(value).filter(k => !Object.hasOwn(schema.properties || {},k));
    if (unknown.length) {
      // Name only bounded, ordinary field identifiers, never arbitrary supplied
      // keys/values (which can contain credentials or injected instructions).
      const label = key => /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key) && !privateKey.test(key) ? key : '[redacted field]';
      fail(at + ': unsupported field(s): ' + unknown.slice(0, 8).map(label).join(', ') +
        '. Allowed fields: ' + Object.keys(schema.properties || {}).slice(0, 50).map(label).join(', ') + '.');
    }
    for (const [k,v] of Object.entries(value)) validate(schema.properties[k],v,at+'.'+k,partial);
    if (!partial) for (const key of schema.required || []) if (value[key] === undefined || value[key] === null || value[key] === '') fail('Required: '+at+'.'+key);
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length > (schema.maxItems || 50)) fail(at+': invalid list.');
    for (const item of value) validate(schema.items,item,at,partial);
  } else if (schema.type === 'integer' || schema.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || schema.type === 'integer' && !Number.isSafeInteger(value) || schema.minimum !== undefined && value < schema.minimum || schema.maximum !== undefined && value > schema.maximum) fail(at+': invalid number.');
  } else if (schema.type === 'boolean') { if (typeof value !== 'boolean') fail(at+': choose Yes or No.'); }
  else if (schema.type === 'string') {
    if (typeof value !== 'string' || value.length > (schema.maxLength || 4000)) fail(at+': invalid text.');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(at+': invalid format.');
  } else fail('Unsupported tool schema.',503);
  if (schema.enum && !schema.enum.includes(value)) fail(at+': choose '+schema.enum.join(', '));
  return value;
}
function role(req) { return req.portalRole || ({1:'admin',2:'manager',3:'sales',4:'engineer'}[Number(req.user.role_id)]); }
function authorise(req, tool, config) {
  if (!tool || !tool.roles.includes(role(req))) fail('This operation is not available to your role.',403);
  if (!config.enabled || !config.roles.includes(role(req))) fail('SolOps AI is disabled for this role.',403);
  if (!config.categories.includes(tool.category)) fail('This AI tool category is disabled.',403);
  if (tool.feature && Number(req.planFeatures?.[tool.feature]) !== 1) fail('Your company plan does not include this operation.',403);
  if (tool.risk !== 'read' && (config.read_only || !config.actions)) fail('SolOps AI is in read-only mode.',403);
}
module.exports = {fail,uuid,canonical,hash,redact,bounded,validate,role,authorise};
