const duplicates = require('./duplicateRecords');

// Provider event IDs are idempotent; phone locks also cover simultaneous manual entries.
async function receive(req, provider, externalId, fields, remark) {
  return duplicates.locked(req.db, fields, async (connection) => {
    try {
      return await duplicates.transaction(connection, async () => {
        const key = String(externalId).slice(0, 191);
        await connection.query(
          "INSERT INTO crm_integration_events(provider,external_id,event_type,status) VALUES (?,?,'lead','processing')",
          [provider, key]
        );
        const found = await duplicates.search(
          connection,
          { phone: fields.mobile_number, alternate: fields.alternate_number },
          { role_id: 1 }
        );
        const source =
          {
            google_ads: 'Google Ads',
            meta_ads: 'Meta Ads',
            whatsapp: 'WhatsApp',
            website: 'Website',
          }[provider] || provider;
        found.data.sort(
          (a, b) =>
            (a.kind === 'customer' ? 0 : 1) - (b.kind === 'customer' ? 0 : 1) ||
            Number(a.id) - Number(b.id)
        );
        let leadId = found.data.find((record) => record.lead_id)?.lead_id;
        if (found.total) {
          const original = found.data.find((record) => record.lead_id) || found.data[0];
          const note = `New enquiry received; source: ${source}. ${String(remark || '').slice(0, 500)}`;
          if (leadId)
            await connection.query(
              "INSERT INTO lead_activity_logs(lead_id,action_type,remark,performed_by) VALUES (?,'New Enquiry',?,NULL)",
              [leadId, note]
            );
          await connection.query(
            "UPDATE crm_integration_events SET status='linked_existing',lead_id=?,detail=? WHERE provider=? AND external_id=?",
            [
              leadId || null,
              `${original.kind} #${original.id}: ${note}`.slice(0, 500),
              provider,
              key,
            ]
          );
          const table =
            original.kind === 'lead'
              ? 'leads'
              : original.kind === 'customer'
                ? 'customers'
                : 'projects';
          const [[owner]] = await connection.query(`SELECT assigned_to FROM ${table} WHERE id=?`, [
            original.id,
          ]);
          if (owner?.assigned_to)
            await require('./notificationService').sendToUser(
              owner.assigned_to,
              {
                title: 'New enquiry on existing record',
                body: note,
                type: 'lead_enquiry',
                referenceId: leadId || null,
              },
              connection
            );
          return { id: leadId || null, linked: true, kind: original.kind, record_id: original.id };
        }
        const [created] = await connection.query(
          "INSERT INTO leads(lead_code,customer_name,mobile_number,email,city,state,pincode,lead_source,priority,status,remark,created_by,solar_requirement,required_kw,address) VALUES (?,?,?,?,?,?,?,?,'Medium','New Lead',?,NULL,?,?,?)",
          [
            'TMP' + require('crypto').randomBytes(8).toString('hex'),
            fields.customer_name,
            fields.mobile_number,
            fields.email || null,
            fields.city || null,
            fields.state || null,
            fields.pincode || null,
            source,
            remark || null,
            fields.solar_requirement || 'Residential',
            fields.required_kw ? Number(fields.required_kw) : null,
            fields.address || null,
          ]
        );
        leadId = created.insertId;
        const code = `LD${String(leadId).padStart(6, '0')}`;
        await connection.query('UPDATE leads SET lead_code=? WHERE id=?', [code, leadId]);
        await connection.query(
          "INSERT INTO lead_activity_logs(lead_id,action_type,new_value,remark,performed_by) VALUES (?,'Lead Created',?,?,NULL)",
          [leadId, code, `Imported from ${source}`]
        );
        await connection.query(
          "UPDATE crm_integration_events SET status='imported',lead_id=? WHERE provider=? AND external_id=?",
          [leadId, provider, key]
        );
        // Store with the import transaction: webhook replays cannot duplicate alerts.
        // Unassigned imports are visible to tenant admins, not unrelated sales users.
        if (provider === 'meta_ads') {
          await connection.query(
            "INSERT INTO notifications(user_id,title,body,type,reference_id) SELECT id,?,?,?,? FROM users WHERE role_id=1 AND LOWER(status)='active' AND is_deleted=0",
            ['New Meta Ads lead received', `${fields.customer_name} (${code}) submitted a Facebook/Instagram form. Assign this lead and start the follow-up.`, 'meta_lead_received', leadId]
          );
        }
        return { id: leadId };
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return { duplicate: true };
      throw error;
    }
  });
}
module.exports = { receive };
