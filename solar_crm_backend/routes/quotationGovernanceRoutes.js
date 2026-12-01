const managerScope=require('../utils/managerScope');
const router=require('express').Router();const{verifyToken}=require('../middleware/authMiddleware');const governance=require('../services/quotationGovernance');
router.use(verifyToken);
router.get('/equipment-review', async (req,res,next) => {
  try {
    if (req.clientInfo?.id && req.user?.client_id && Number(req.user.client_id)!==Number(req.clientInfo.id)) return res.sendStatus(403);
    const data = await require('../services/quotationBomReport').report(req.db, req.user, req.query, req.portalRole);
    res.json({success:true,data});
  } catch(error) { if(error.status)return res.status(error.status).json({success:false,message:error.message});next(error); }
});
router.get('/:id/equipment-audit', async (req,res,next) => {
  try {
    if (![1,2,3].includes(Number(req.user.role_id)) && req.portalRole !== 'finance') return res.sendStatus(403);
    if (req.clientInfo?.id && req.user?.client_id && Number(req.user.client_id)!==Number(req.clientInfo.id)) return res.sendStatus(403);
    const [[quote]] = await req.db.query('SELECT * FROM quotations WHERE id=?',[req.params.id]);
    if(!quote || !await governance.accessible(req.db,quote,{...req.user,portal_role:req.portalRole || req.user.portal_role})) return res.sendStatus(404);
    const history = require('../services/quotationBomHistory');
    await history.ensure(req.db);
    res.json({success:true,data:await history.history(req.db,quote.id)});
  } catch(error) { next(error); }
});
router.use((req,res,next)=>{if(req.clientInfo?.id&&req.user?.client_id&&Number(req.user.client_id)!==Number(req.clientInfo.id))return res.status(403).json({success:false,message:"Sign out and sign in to this company again to use the sales workflow."});next();});router.use(async(req,res,next)=>{if(![1,2,3].includes(Number(req.user.role_id)) && req.portalRole!=='finance')return res.sendStatus(403);try{await governance.ensure(req.db);next();}catch{res.sendStatus(503);}});
router.get('/pending',async(req,res)=>{if(![1,2].includes(Number(req.user.role_id)) && req.portalRole!=='finance')return res.sendStatus(403);try{const[rows]=await req.db.query(`SELECT id,quotation_number,customer_name,base_price,structure_installation_cost,discount_amount,net_payable_amount,revision_number,discount_approval FROM quotations WHERE discount_approval='pending'${managerScope.linked(req.db,'quotations.lead_id')} ORDER BY updated_at ASC LIMIT 100`);res.json({success:true,data:rows});}catch{res.sendStatus(500);}});
router.get('/:id/revisions',async(req,res)=>{try{const[quotes]=await req.db.query('SELECT * FROM quotations WHERE id=?',[req.params.id]);if(!quotes[0]||!await governance.accessible(req.db,quotes[0],req.user))return res.sendStatus(404);const[rows]=await req.db.query('SELECT revision_number,snapshot_json,created_by,created_at FROM quotation_revisions WHERE quotation_id=? ORDER BY revision_number DESC',[req.params.id]);res.json({success:true,data:rows.map(row=>({...row,snapshot:JSON.parse(row.snapshot_json),snapshot_json:undefined}))});}catch{res.sendStatus(500);}});
router.post('/:id/approval',async(req,res)=>{if(Number(req.user.role_id)!==1)return res.sendStatus(403);const {decision,note,revision_number}=req.body;if(!['approved','rejected'].includes(decision)||!String(note||'').trim())return res.status(400).json({success:false,message:'Enter an approval/rejection note.'});const connection=await req.db.getConnection();try{await connection.beginTransaction();const[rows]=await connection.query('SELECT * FROM quotations WHERE id=? FOR UPDATE',[req.params.id]);const row=rows[0];if(!row||row.discount_approval!=='pending'||Number(row.revision_number)!==Number(revision_number)){await connection.rollback();return res.status(409).json({success:false,message:'This revision has changed or was already reviewed. Refresh before approving.'});}await connection.query('UPDATE quotations SET discount_approval=?,approval_by=?,approval_note=? WHERE id=?',[decision,req.user.id,String(note).slice(0,2000),row.id]);const[updated]=await connection.query('SELECT * FROM quotations WHERE id=?',[row.id]);await connection.query('UPDATE quotation_revisions SET snapshot_json=? WHERE quotation_id=? AND revision_number=?',[JSON.stringify(updated[0]),row.id,row.revision_number]);await connection.commit();res.json({success:true,message:`Discount ${decision}.`});}catch{await connection.rollback();res.sendStatus(500);}finally{connection.release();}});
module.exports=router;
