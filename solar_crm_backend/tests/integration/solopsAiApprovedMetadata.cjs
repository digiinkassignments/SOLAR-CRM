'use strict';
const {createHash}=require('node:crypto'),manifest=require('../fixtures/solopsAiApprovedSchemas.json');
function approved(declaration){return manifest.approved[declaration.name]===createHash('sha256').update(JSON.stringify({name:declaration.name,description:declaration.description,parametersJsonSchema:declaration.parametersJsonSchema})).digest('hex');}
module.exports={approved};
