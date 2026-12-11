const express = require("express");
const router = express.Router();

const { verifyToken } = require("../middleware/authMiddleware");
const {
  runCalculation,
  saveCalculation,
  getCalculations,
  getCalculationById,
} = require("../controllers/calculatorController");

router.use(verifyToken);
const stateValues = require('../services/solar/stateValues');
const cashflowSettings = require('../services/solar/cashflowSettings');
router.get('/assumptions', async(req,res)=>{
  try{res.json({success:true,data:await cashflowSettings.get(req.db)});}
  catch(e){res.status(e.status||500).json({success:false,message:e.status?e.message:'Could not load assumptions'});}
});
router.put('/assumptions', async(req,res)=>{
  try{res.json({success:true,data:await cashflowSettings.save(req.db,req.body,req.user.id)});}
  catch(e){res.status(e.status||500).json({success:false,message:e.status?e.message:'Could not save assumptions'});}
});
router.get('/state-values', async (req,res) => {
  try { res.json({success:true,data:await stateValues.list(req.db)}); }
  catch(e) { res.status(e.status || 500).json({success:false,message:e.status ? e.message : 'Could not load state values'}); }
});
router.put('/state-values/:state', async (req,res) => {
  try { res.json({success:true,data:await stateValues.update(req.db,req.params.state,req.body,req.user.id)}); }
  catch(e) { res.status(e.status || 500).json({success:false,message:e.status ? e.message : 'Could not save state values'}); }
});
// All calculator calls require login; no role restriction.
router.post("/calculate", runCalculation);

// Save calculation to tenant DB
router.post("/save", saveCalculation);

// List saved calculations
router.get("/", getCalculations);

// Get single calculation by ID
router.get("/:id", getCalculationById);

module.exports = router;
