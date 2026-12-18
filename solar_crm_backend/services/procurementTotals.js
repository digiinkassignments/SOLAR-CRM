'use strict';
// Existing purchase-order calculation shared by source creation and typed edits.
module.exports=items=>Array.isArray(items)?items.reduce((sum,item)=>sum+(parseFloat(item.quantity||item.qty)||0)*(parseFloat(item.unit_price||item.rate||item.price)||0),0):0;
