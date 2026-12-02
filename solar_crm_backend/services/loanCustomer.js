const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
async function resolve(db,body,user){
 let customerId=body.customer_id;
 if(!customerId&&body.project_id){const [[project]]=await db.query('SELECT customer_id FROM projects WHERE id=? AND is_deleted=0',[body.project_id]);customerId=project?.customer_id;}
 const id=Number(customerId);if(!Number.isSafeInteger(id)||id<=0)fail('Select a customer from the Customers directory.');
 await require('./customerWorkspace').accessibleCustomer(db,id,user);
 const [[customer]]=await db.query("SELECT * FROM customers WHERE id=? AND LOWER(COALESCE(status,'')) NOT IN ('archived','deleted')",[id]);
 if(!customer)fail('Customer is no longer available.',404);
 if(body.lead_id&&Number(body.lead_id)!==Number(customer.lead_id))fail('The selected customer does not match this lead.');
 if(customer.lead_id){const [[lead]]=await db.query('SELECT id FROM leads WHERE id=? AND is_deleted=0',[customer.lead_id]);if(!lead)fail('The customer linked lead is no longer available.',409);}
 if(body.project_id){const [[project]]=await db.query('SELECT customer_id,lead_id FROM projects WHERE id=? AND is_deleted=0',[body.project_id]);if(!project||!(Number(project.customer_id)===id||customer.lead_id&&Number(project.lead_id)===Number(customer.lead_id)))fail('The project does not belong to this customer.');}
 return {...body,customer_id:id,lead_id:customer.lead_id||null,customer_name:customer.customer_name,customer_phone:customer.mobile_number,customer_email:customer.email||null,city:customer.city||null,state:customer.state||null,electricity_consumer_no:customer.electricity_consumer_number||body.electricity_consumer_no||null};
}
module.exports={resolve};
