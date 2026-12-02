const scope=require('../utils/managerScope');
async function list(db,customers){if(!customers.length)return [];
 const [tables]=await db.query("SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='solar_loans'");if(!tables.length)return [];
 const [columns]=await db.query("SHOW COLUMNS FROM solar_loans LIKE 'customer_id'");const explicit=columns.length>0;
 const legacy=`(s.lead_id IN (SELECT cl.id FROM leads cl WHERE cl.customer_id=c.id OR cl.id=c.lead_id) OR s.project_id IN (SELECT p.id FROM projects p WHERE p.customer_id=c.id AND p.is_deleted=0))`;
 const link=explicit?`(s.customer_id=c.id OR (s.customer_id IS NULL AND ${legacy}))`:legacy;
 const manager=scope.managerId(db);
 const where=manager?` AND (s.lead_id IN (SELECT ml.id FROM leads ml WHERE ${scope.leadFor(manager,'ml')}) OR (s.lead_id IS NULL AND c.assigned_to IN (${scope.team(manager)})))`:'';
 const [rows]=await db.query(`SELECT DISTINCT c.id AS ledger_customer_id,s.id,s.lead_id,s.project_id,${explicit?'s.customer_id,':''}s.bank_name,s.bank_branch,s.portal_application_no,s.loan_stage,s.side_status,s.loan_amount_applied,s.sanctioned_amount,s.disbursed_amount,s.interest_rate,s.tenure_months,s.monthly_emi,s.applied_date,s.sanction_date,s.disbursal_date,s.created_at,s.updated_at FROM customers c JOIN solar_loans s ON ${link} WHERE c.id IN (?)${where} ORDER BY s.created_at DESC,s.id DESC`,[customers.map(c=>Number(c.id))]);return rows;
}
module.exports={list};
