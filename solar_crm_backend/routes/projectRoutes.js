const express = require("express");
const router = express.Router();
const projectController = require("../controllers/projectController");

const { verifyToken } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { clientDbMiddleware } = require("../config/clientDb");

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SITE_ENGINEER = 4;

// Middleware aliases
const authMiddleware = verifyToken;
const projectEditor = authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SITE_ENGINEER);
const allowProjectEditor = (req,res,next) => req.portalRole === 'application-manager' ? next() : projectEditor(req,res,next);

// ── PROTECTED CRM ROUTES (All project endpoints require auth & client DB injection) ──
router.use(authMiddleware);
// Tenant database and manager scope are established by app middleware.

// ── PROJECT ROUTES ──
// View routes allowed for Admin & Manager & Site Engineer
router.get("/stats", projectController.getProjectStats);
router.get("/completed-surveys", projectController.getCompletedSurveysHandler);
router.get("/", projectController.getAllProjects);
const procurement=require('../services/projectProcurement');
const procurementHandler=fn=>async(req,res)=>{try{res.json({success:true,data:await fn(req)});}catch(e){res.status(e.status||500).json({message:e.status?e.message:'Could not save procurement. Please retry.'});}};
const stockEnabled=req=>procurement.usesStock(req.db);
router.get('/:id/procurement',procurementHandler(async req=>procurement.get(req.db,req.params.id,await stockEnabled(req))));
router.put('/:id/procurement',allowProjectEditor,procurementHandler(async req=>procurement.save(req.db,req.params.id,req.body,req.user.id,await stockEnabled(req))));
router.post('/:id/procurement/skip',allowProjectEditor,procurementHandler(req=>procurement.skip(req.db,req.params.id,req.user.id)));
router.get("/:id", projectController.getProjectById);

// Creation & Stage update
router.post("/", authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), projectController.createProject);
router.put("/:id/stage", allowProjectEditor, projectController.updateProjectStage);
router.put("/:id", allowProjectEditor, projectController.updateProject);

// Only Super Admin can delete a project
router.delete("/:id", authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), projectController.deleteProject);

module.exports = router;
