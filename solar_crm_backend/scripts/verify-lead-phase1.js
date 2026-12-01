require('dotenv').config();
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');

async function main() {
  const master = mysql.createPool({ host: process.env.MASTER_DB_HOST || process.env.DB_HOST, user: process.env.MASTER_DB_USER || process.env.DB_USER, password: process.env.MASTER_DB_PASSWORD || process.env.DB_PASSWORD, database: 'db_digiink_master' });
  try {
    const [clients] = await master.query("SELECT id,db_name,subdomain FROM clients WHERE status <> 'Deleted' AND db_name IS NOT NULL");
    for (const client of clients) {
      const db = mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: client.db_name });
      try {
        for (const role of [1, 2, 3]) {
          const [[user]] = await db.query('SELECT id,role_id FROM users WHERE role_id=? AND is_deleted=0 ORDER BY id LIMIT 1', [role]);
          if (!user) { console.log(client.db_name, 'role', role, 'no account; skipped'); continue; }
          // Short-lived read-only verification session; never print credentials.
          const token = jwt.sign({ id: user.id, role_id: user.role_id, client_id: client.id }, process.env.JWT_SECRET, { expiresIn: '60s' });
          const start = Date.now();
          const response = await fetch(`https://${client.subdomain}.solops.cloud/api/leads?limit=50`, { headers: { Authorization: `Bearer ${token}` } });
          assert.equal(response.status, 200, `Lead API role ${role} returned ${response.status}`);
          const body = await response.json();
          assert.equal(body.success, true);
          for (const lead of body.data || []) {
            assert.ok(lead.next_step); assert.ok(lead.primary_action);
            if (lead.next_survey) { assert.equal(lead.status, 'Site Survey Scheduled'); assert.equal(lead.pipeline_index, 3); }
            if (lead.pipeline_index != null) assert.ok(lead.pipeline_index >= 0 && lead.pipeline_index <= 7);
          }
          console.log(client.db_name, 'role', role, 'HTTP 200', 'rows', body.data?.length || 0, 'ms', Date.now() - start);
        }
      } finally { await db.end(); }
    }
  } finally { await master.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
