const express = require("express");
const router = express.Router();

const { verifyToken } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { uploadStock, processStockImage } = require("../middleware/uploadMiddleware");

const {
  getCategories,
  getItems,
  getItemById,
  getItemByBarcode,
  quickScanIn,
  createItem,
  updateItem,
  deleteItem,
  bulkDeleteItems,
  createTransaction,
  getTransactions,
  getAlerts,
  resolveAlert,
  getStockReport,
  bulkImportItems,
} = require("../controllers/stockController");

// Protected by JWT
router.use(verifyToken);

// Read-only stock catalog accessible by all authenticated staff (for Daily Site Logs, BOM, Inspections)
router.get("/categories", getCategories);
router.get("/items", getItems);
router.get("/items/:id", getItemById);
router.get("/items/barcode/:code", getItemByBarcode);

const corrections=require('../services/stockCorrections');
const wrap=fn=>async(req,res)=>{try{res.json({success:true,data:await fn(req)});}catch(e){res.status(e.status||400).json({success:false,message:e.message});}};
router.get('/items/:id/lots',wrap(req=>require('../services/stockFifo').lots(req.db,req.params.id)));
router.put('/items/:id/opening-rate',wrap(req=>require('../services/stockFifo').setOpeningRate(req.db,req.params.id,req.body,req.user)));
router.get('/customers',wrap(req=>corrections.lookup(req.db,req.query)));
router.get('/transactions/:id/history',wrap(req=>corrections.history(req.db,req.params.id)));
router.put('/transactions/:id',wrap(req=>corrections.edit(req.db,req.params.id,req.body,req.user)));
router.delete('/transactions/:id',(req,res)=>res.status(405).json({success:false,message:'Stock transactions cannot be deleted. Edit the quantity to 0 instead.'}));
router.get('/transactions',getTransactions);

// All mutating or sensitive operations restricted to Admin (role 1) and authorized managers
router.use(authorizeRoles(1, 2));

// Reports
router.get("/report", getStockReport);

// Barcode & QR Quick Scan Operations
router.post("/quick-scan-in", quickScanIn);

// Transactions

router.post("/transactions", createTransaction);

// Alerts
router.get("/alerts", getAlerts);
router.put("/alerts/:id/resolve", resolveAlert);

// Stock Items CRUD & Bulk Import
router.post("/items/bulk-import", bulkImportItems);
router.post("/items/bulk-delete", bulkDeleteItems);
router.post("/items", uploadStock.single("image"), processStockImage, createItem);
router.put("/items/:id", uploadStock.single("image"), processStockImage, updateItem);
router.delete("/items/:id", deleteItem);

module.exports = router;

