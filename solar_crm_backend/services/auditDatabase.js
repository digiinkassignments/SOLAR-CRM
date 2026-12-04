const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID, createHash } = require('node:crypto');
const storage = new AsyncLocalStorage(),
  wrapped = new WeakSet(),
  initializing = new WeakMap();
const RAW = Symbol('auditRawQuery');
const VERSION = 'row-audit-1';
const internal = (name) => /^crm_audit_/.test(name);
const secret =
  /password|passwd|secret|token|authorization|cookie|otp|credential|api.?key|webhook.?key|client.?key|verification.?code|reset.?code|security.?code|^pin$|^html$|html_body|text_body|message_body|email_body|raw_headers|private.?key|access.?key|passphrase|smtp|bank|ifsc|aadh?aar|pan_number|signature|latitude|longitude|base64|recovery|^code$|file_url|document_url|image|photo|attachment|certificate_url|url$|link$|hash$/i;
const volatile = new Set([
  'last_active_ms',
  'refresh_hash',
  'previous_refresh_hash',
  'refresh_rotated_ms',
  'last_seen_ms',
]);
const ident = (s) => '`' + String(s).replace(/`/g, '``') + '`';
const literal = (s) => "'" + String(s).replace(/'/g, "''") + "'";
function sqlValue(alias, c) {
  const v = alias + '.' + ident(c.COLUMN_NAME),
    type = c.DATA_TYPE.toLowerCase();
  if (secret.test(c.COLUMN_NAME) || /blob|binary|geometry|point|polygon|json/.test(type))
    return `IF(${v} IS NULL,NULL,'[Redacted]')`;
  if (/text/.test(type))
    return `IF(${v} IS NULL,NULL,IF(JSON_VALID(${v}),IF(JSON_TYPE(${v}) IN ('OBJECT','ARRAY'),'[Structured value redacted]',LEFT(${v},4000)),LEFT(${v},4000)))`;
  if (/int|decimal|float|double|bit/.test(type) && type !== 'enum') return v;
  return `IF(${v} IS NULL,NULL,IF(JSON_VALID(CAST(${v} AS CHAR)),IF(JSON_TYPE(CAST(${v} AS CHAR)) IN ('OBJECT','ARRAY'),'[Structured value redacted]',LEFT(CAST(${v} AS CHAR),4000)),LEFT(CAST(${v} AS CHAR),4000)))`;
}
function rowJson(alias, cols, replace = {}) {
  return (
    'JSON_OBJECT(' +
    cols
      .flatMap((c) => [literal(c.COLUMN_NAME), replace[c.COLUMN_NAME] || sqlValue(alias, c)])
      .join(',') +
    ')'
  );
}
function primary(alias, cols) {
  const pk = cols.filter((c) => c.COLUMN_KEY === 'PRI');
  return pk.length
    ? `LEFT(CONCAT_WS(' / ',${pk.map((c) => `CAST(${alias}.${ident(c.COLUMN_NAME)} AS CHAR)`).join(',')}),500)`
    : `'[No primary key]'`;
}
function triggerName(table, op) {
  return (
    'crm_ar_' +
    createHash('sha256').update(table).digest('hex').slice(0, 22) +
    '_' +
    op.toLowerCase()
  );
}
const q = (c, ...args) => (c[RAW] || c.query.bind(c))(...args);
async function schema(c) {
  await q(
    c,
    `CREATE TABLE IF NOT EXISTS crm_audit_rows (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_id CHAR(36) NULL,occurred_ms BIGINT NOT NULL,
 actor_id BIGINT NULL,actor_name VARCHAR(160) NULL,actor_role VARCHAR(100) NULL,
 table_name VARCHAR(128) NOT NULL,operation VARCHAR(16) NOT NULL,record_key VARCHAR(500) NULL,
 database_user VARCHAR(200) NULL,connection_id BIGINT NULL,old_values JSON NULL,new_values JSON NULL,changed_fields JSON NULL,
 INDEX audit_row_request(request_id,id),INDEX audit_row_table(table_name,id),INDEX audit_row_actor(actor_id,id),INDEX audit_row_time(occurred_ms,id)
 ) ENGINE=InnoDB`
  );
  await q(
    c,
    `CREATE TABLE IF NOT EXISTS crm_audit_coverage (
 table_name VARCHAR(128) PRIMARY KEY,fingerprint CHAR(64) NULL,state VARCHAR(24) NOT NULL,
 checked_ms BIGINT NOT NULL,error_code VARCHAR(80) NULL
 ) ENGINE=InnoDB`
  );
}
function insertSql(table, op, key, oldJson, newJson, changed) {
  return `INSERT INTO crm_audit_rows(request_id,occurred_ms,actor_id,actor_name,actor_role,table_name,operation,record_key,database_user,connection_id,old_values,new_values,changed_fields)
 VALUES(@crm_audit_request,CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 AS UNSIGNED),@crm_audit_actor,LEFT(@crm_audit_name,160),@crm_audit_role,${literal(table)},${literal(op)},${key},USER(),CONNECTION_ID(),${oldJson},${newJson},${changed})`;
}
async function installTable(c, table, allCols, cascades = []) {
  if (internal(table)) return;
  const cols = allCols.filter((x) => x.TABLE_NAME === table);
  if (!cols.length) return;
  const fingerprint = createHash('sha256')
    .update(VERSION + secret.source + sqlValue.toString() + rowJson.toString() + insertSql.toString() + installTable.toString() + JSON.stringify({ cols, cascades }))
    .digest('hex');
  const [[existing]] = await q(
    c,
    'SELECT fingerprint,state FROM crm_audit_coverage WHERE table_name=?',
    [table]
  );
  const [triggers] = await q(
    c,
    'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE=?',
    [table]
  );
  if (
    existing?.fingerprint === fingerprint &&
    existing.state === 'Covered' &&
    ['INSERT', 'UPDATE', 'DELETE'].every((op) =>
      triggers.some((t) => t.TRIGGER_NAME === triggerName(table, op))
    )
  )
    return;
  await q(
    c,
    "INSERT INTO crm_audit_coverage(table_name,state,checked_ms) VALUES(?,'Installing',?) ON DUPLICATE KEY UPDATE state='Installing',checked_ms=VALUES(checked_ms)",
    [table, Date.now()]
  );
  try {
    const compared = cols.filter((x) => !volatile.has(x.COLUMN_NAME));
    for (const op of ['INSERT', 'UPDATE', 'DELETE']) {
      const name = triggerName(table, op),
        alias = op === 'DELETE' ? 'OLD' : 'NEW';
      const changes =
        op === 'UPDATE'
          ? `CONCAT('[',CONCAT_WS(',',${compared.map((x) => `IF((NOT(OLD.${ident(x.COLUMN_NAME)} <=> NEW.${ident(x.COLUMN_NAME)}) OR NOT(CAST(OLD.${ident(x.COLUMN_NAME)} AS BINARY) <=> CAST(NEW.${ident(x.COLUMN_NAME)} AS BINARY))),${literal(JSON.stringify(x.COLUMN_NAME))},NULL)`).join(',') || 'NULL'}),']')`
          : 'JSON_ARRAY(' + cols.map((x) => literal(x.COLUMN_NAME)).join(',') + ')';
      let body =
        insertSql(
          table,
          op,
          primary(alias, cols),
          op === 'INSERT' ? 'NULL' : rowJson('OLD', cols),
          op === 'DELETE' ? 'NULL' : rowJson('NEW', cols),
          changes
        ) + ';';
      if (op === 'UPDATE')
        body = `IF ${compared.map((x) => `(NOT(OLD.${ident(x.COLUMN_NAME)} <=> NEW.${ident(x.COLUMN_NAME)}) OR NOT(CAST(OLD.${ident(x.COLUMN_NAME)} AS BINARY) <=> CAST(NEW.${ident(x.COLUMN_NAME)} AS BINARY)))`).join(' OR ') || 'FALSE'} THEN ${body} END IF;`;
      // FK cascades bypass normal child triggers in InnoDB. Capture descendant rows
      // before the parent deletion, inside that same transaction.
      if (op === 'DELETE')
        for (const path of cascades) {
          const last = path[path.length - 1],
            childCols = allCols.filter((x) => x.TABLE_NAME === last.child);
          const joins = path
            .map((edge, i) =>
              i === 0
                ? `${ident(edge.child)} c0`
                : `JOIN ${ident(edge.child)} c${i} ON ${edge.cols.map((x) => `c${i}.${ident(x.child)}=c${i - 1}.${ident(x.parent)}`).join(' AND ')}`
            )
            .join(' ');
          const where = path[0].cols
              .map((x) => `c0.${ident(x.child)}=OLD.${ident(x.parent)}`)
              .join(' AND '),
            a = 'c' + (path.length - 1);
          const setNull = last.rule === 'SET NULL',
            replacements = Object.fromEntries(last.cols.map((x) => [x.child, 'NULL']));
          body += `INSERT INTO crm_audit_rows(request_id,occurred_ms,actor_id,actor_name,actor_role,table_name,operation,record_key,database_user,connection_id,old_values,new_values,changed_fields) SELECT @crm_audit_request,CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 AS UNSIGNED),@crm_audit_actor,LEFT(@crm_audit_name,160),@crm_audit_role,${literal(last.child)},${literal(setNull ? 'CASCADE SET NULL' : 'CASCADE DELETE')},${primary(a, childCols)},USER(),CONNECTION_ID(),${rowJson(a, childCols)},${setNull ? rowJson(a, childCols, replacements) : 'NULL'},JSON_ARRAY(${(setNull ? last.cols.map((x) => x.child) : childCols.map((x) => x.COLUMN_NAME)).map(literal).join(',')}) FROM ${joins} WHERE ${where};`;
        }
      await q(c, 'DROP TRIGGER IF EXISTS ' + ident(name));
      await q(
        c,
        `CREATE TRIGGER ${ident(name)} ${op === 'DELETE' ? 'BEFORE' : 'AFTER'} ${op} ON ${ident(table)} FOR EACH ROW BEGIN ${body} END`
      );
    }
    await q(
      c,
      "UPDATE crm_audit_coverage SET fingerprint=?,state='Covered',checked_ms=?,error_code=NULL WHERE table_name=?",
      [fingerprint, Date.now(), table]
    );
  } catch (e) {
    await q(
      c,
      "UPDATE crm_audit_coverage SET state='Error',checked_ms=?,error_code=? WHERE table_name=?",
      [Date.now(), e.code || 'TRIGGER_FAILED', table]
    );
    throw e;
  }
}
async function refreshUnlocked(c, onlyTable) {
  await schema(c);
  const [cols] = await q(
    c,
    `SELECT c.TABLE_NAME,c.COLUMN_NAME,c.DATA_TYPE,c.COLUMN_KEY,c.COLUMN_TYPE,t.ENGINE FROM information_schema.COLUMNS c JOIN information_schema.TABLES t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME WHERE c.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE' ORDER BY c.TABLE_NAME,c.ORDINAL_POSITION`
  );
  const [fks] = await q(
    c,
    `SELECT k.CONSTRAINT_NAME,k.TABLE_NAME AS child,k.COLUMN_NAME AS child_col,k.REFERENCED_TABLE_NAME AS parent,k.REFERENCED_COLUMN_NAME AS parent_col,r.DELETE_RULE,r.UPDATE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION`
  );
  const edges = [];
  for (const col of cols.filter((c) => !internal(c.TABLE_NAME) && c.ENGINE !== 'InnoDB')) {
    await q(
      c,
      "INSERT INTO crm_audit_coverage(table_name,state,checked_ms,error_code) VALUES(?,'Error',?,'AUDIT_NON_TRANSACTIONAL_ENGINE') ON DUPLICATE KEY UPDATE state='Error',checked_ms=VALUES(checked_ms),error_code=VALUES(error_code)",
      [col.TABLE_NAME, Date.now()]
    );
    throw Object.assign(Error('Transactional audit requires InnoDB tables'), {
      code: 'AUDIT_NON_TRANSACTIONAL_ENGINE',
    });
  }
  for (const f of fks.filter((f) => ['CASCADE', 'SET NULL'].includes(f.UPDATE_RULE))) {
    await q(
      c,
      "INSERT INTO crm_audit_coverage(table_name,state,checked_ms,error_code) VALUES(?,'Error',?,'AUDIT_UPDATE_CASCADE') ON DUPLICATE KEY UPDATE state='Error',checked_ms=VALUES(checked_ms),error_code=VALUES(error_code)",
      [f.parent, Date.now()]
    );
    throw Object.assign(Error('ON UPDATE cascading keys require audit support'), {
      code: 'AUDIT_UPDATE_CASCADE',
    });
  }
  for (const f of fks.filter((f) => ['CASCADE', 'SET NULL'].includes(f.DELETE_RULE))) {
    let edge = edges.find((e) => e.child === f.child && e.name === f.CONSTRAINT_NAME);
    if (!edge) {
      edge = {
        name: f.CONSTRAINT_NAME,
        parent: f.parent,
        child: f.child,
        rule: f.DELETE_RULE,
        cols: [],
      };
      edges.push(edge);
    }
    edge.cols.push({ child: f.child_col, parent: f.parent_col });
  }
  const tables = [...new Set(cols.map((c) => c.TABLE_NAME))].filter((t) => !internal(t));
  // Refresh all ancestors after child DDL as their cascade snapshots also change.
  const affected = new Set(onlyTable ? [onlyTable] : tables);
  let grew = true;
  while (grew) {
    grew = false;
    for (const edge of edges)
      if (affected.has(edge.child) && !affected.has(edge.parent)) {
        affected.add(edge.parent);
        grew = true;
      }
  }
  for (const table of tables.filter((t) => affected.has(t))) {
    const paths = [];
    function walk(parent, path, seen) {
      for (const edge of edges.filter((e) => e.parent === parent && !internal(e.child))) {
        if (seen.has(edge.child))
          throw Object.assign(
            Error('Self/cyclic cascading FK requires explicit audit design: ' + table),
            { code: 'AUDIT_CASCADE_CYCLE' }
          );
        const p = [...path, edge];
        paths.push(p);
        if (edge.rule === 'CASCADE') walk(edge.child, p, new Set([...seen, edge.child]));
      }
    }
    try {
      walk(table, [], new Set([table]));
    } catch (e) {
      await q(
        c,
        "INSERT INTO crm_audit_coverage(table_name,state,checked_ms,error_code) VALUES(?,'Error',?,?) ON DUPLICATE KEY UPDATE state='Error',checked_ms=VALUES(checked_ms),error_code=VALUES(error_code)",
        [table, Date.now(), e.code]
      );
      throw e;
    }
    await installTable(c, table, cols, paths);
  }
  return { tables: tables.length };
}
async function refresh(c,onlyTable){
  const [[lock]]=await q(c,"SELECT GET_LOCK(CONCAT('crm_ar_',LEFT(SHA2(DATABASE(),256),40)),30) AS acquired");
  if(Number(lock.acquired)!==1)throw Object.assign(Error('Audit schema is being checked. Please retry.'),{code:'AUDIT_SCHEMA_BUSY'});
  try{return await refreshUnlocked(c,onlyTable);}finally{await q(c,"SELECT RELEASE_LOCK(CONCAT('crm_ar_',LEFT(SHA2(DATABASE(),256),40)))");}
}
async function context(c) {
  const store = storage.getStore(),
    u = store?.req?.sessionUser || store?.actor;
  await q(c, 'SET @crm_audit_request=?,@crm_audit_actor=?,@crm_audit_name=?,@crm_audit_role=?', [
    store?.requestId || null,
    u?.id || null,
    u?.full_name || u?.name || null,
    u?.role_id == null ? null : String(u.role_id),
  ]);
}
function connection(c) {
  if (c[RAW]) return c;
  c[RAW] = c.query.bind(c);
  const rawExecute = c.execute.bind(c);
  async function run(method, args) {
    const result = await method(...args);
    const sql = typeof args[0] === 'string' ? args[0] : args[0]?.sql || '';
    if (
      /^\s*(CREATE\s+TABLE|ALTER\s+TABLE|RENAME\s+TABLE)/i.test(sql) &&
      !/^\s*(?:CREATE|ALTER)\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?crm_audit_/i.test(sql)
    ) {
      const match = sql.match(
        /^\s*(?:CREATE|ALTER)\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:`?[\w$]+`?\.)?`?([\w$]+)`?/i
      );
      await refresh(c, match?.[1]);
    }
    return result;
  }
  c.query = (...args) => run(c[RAW], args);
  c.execute = (...args) => run(rawExecute, args);
  return c;
}
function instrument(pool) {
  if (wrapped.has(pool)) return pool;
  wrapped.add(pool);
  const acquire = pool.getConnection.bind(pool);
  pool.getConnection = async () => {
    if (!initializing.has(pool))
      initializing.set(
        pool,
        (async () => {
          const c = await acquire();
          try {
            await context(c);
            await refresh(c);
          } finally {
            c.release();
          }
        })().catch((e) => {
          initializing.delete(pool);
          throw e;
        })
      );
    await initializing.get(pool);
    const c = connection(await acquire());
    try {
      await context(c);
      return c;
    } catch (e) {
      c.release();
      throw e;
    }
  };
  for (const method of ['query', 'execute'])
    pool[method] = async (...args) => {
      const c = await pool.getConnection();
      try {
        return await c[method](...args);
      } finally {
        c.release();
      }
    };
  return pool;
}
function contextMiddleware(req, res, next) {
  const requestId = randomUUID();
  req.auditRequestId = requestId;
  storage.run({ requestId, req }, next);
}
async function install(pool) {
  const c = await pool.getConnection();
  try {
    return await refresh(c);
  } finally {
    c.release();
  }
}
let timer,
  busy = false;
function start() {
  if (timer) return;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const { masterDb } = require('../config/masterDb'),
        { getClientPool } = require('../config/clientDb');
      const [tenants] = await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");
      for (const t of tenants)
        try {
          await install(getClientPool(t.db_name));
        } catch (e) {
          console.error('Audit coverage gap:', t.db_name, e.code || 'COVERAGE_FAILED');
        }
    } catch (e) {
      console.error('Audit coverage refresh unavailable:', e.code || 'FAILED');
    } finally {
      busy = false;
    }
  }, 300000);
  timer.unref();
}
module.exports = {
  instrument,
  contextMiddleware,
  install,
  refresh,
  storage,
  triggerName,
  secret,
  start,
};
