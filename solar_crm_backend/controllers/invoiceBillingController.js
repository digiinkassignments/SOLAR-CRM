const service = require('../services/invoiceBilling');
const wrap = task => async (req, res) => {
  try {
    const data = await task(req);
    res.json({ success: true, data });
  } catch (error) {
    if (!error.status) console.error('Invoice billing operation failed:', error.code || error.message);
    res.status(error.status || 400).json({ success: false, message: error.status ? error.message : 'Invoice operation failed. Refresh and try again.' });
  }
};
module.exports = {
  create: wrap(req => service.create(req.db, req.body, req.user)),
  preview: wrap(req => service.preview(req.db, req.body, req.user)),
  update: wrap(req => service.update(req.db, req.params.id, req.body, req.user)),
  issue: wrap(req => service.update(req.db, req.params.id, req.body, req.user, true)),
  remove: wrap(req => service.remove(req.db, [req.params.id], req.user)),
  bulkRemove: wrap(req => service.remove(req.db, req.body.ids, req.user)),
  credit: wrap(req => service.credit(req.db, req.params.id, req.body, req.user)),
  history: wrap(req => service.history(req.db, req.params.id, req.user)),
  settings: wrap(req => service.settings(req.db, req.user, req.method === 'PUT' ? req.body : null)),
  publicCredit: wrap(async req => {
    await service.ensure(req.db);
    if (!/^[a-f0-9]{48}$/.test(req.params.token) || !/^[a-f0-9]{48}$/.test(req.params.creditToken)) throw Object.assign(new Error('Credit note not found.'), { status: 404 });
    const [[row]] = await req.db.query(`SELECT cn.* FROM customer_credit_notes cn JOIN invoices inv ON inv.id=cn.invoice_id
      WHERE inv.public_token=? AND cn.public_token=? AND inv.status<>'Draft'`, [req.params.token, req.params.creditToken]);
    if (!row?.snapshot_json) throw Object.assign(new Error('Credit note not found.'), { status: 404 });
    const [[company]] = await req.db.query('SELECT * FROM settings LIMIT 1');
    return service.publicDocument({ ...service.creditDocument(row), company: company || {} });
  }),
};
