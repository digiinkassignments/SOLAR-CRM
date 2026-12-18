const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const {
  getLeadCopilotAnalysis,
  getProposalSavingsAnalysis
} = require("../controllers/aiCopilotController");

// Protected Route: GET /api/ai/lead-copilot/:id
router.get("/lead-copilot/:id", verifyToken, (_req,res)=>res.status(410).json({success:false,message:'The old Copilot has moved to SolOps AI. Open the sparkle icon in the company workspace.'}));

// Route: POST /api/ai/proposal-analysis (available for proposal calculations & dynamic views)
router.post("/proposal-analysis", (_req,res)=>res.status(410).json({success:false,message:'Use the authorised SolOps AI calculator tools in the company workspace.'}));

module.exports = router;
