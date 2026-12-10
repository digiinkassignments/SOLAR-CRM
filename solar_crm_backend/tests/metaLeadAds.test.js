const test = require('node:test'),
  assert = require('node:assert/strict');
process.env.INTEGRATION_ENCRYPTION_KEY = 'a'.repeat(64);
const ads = require('../services/metaLeadAds'),
  security = require('../utils/integrationSecurity');
const settings = () => ({
  pages: [{
    id: '123',
    name: 'Client Page'
  }],
  form_mode: 'all',
  selected_form_ids: [],
  mapping: {},
  forms: {},
  include_answers: true
});
const row = () => ({
  enabled: 1,
  config: {
    api_version: 'v26.0',
    page_id: '123',
    app_id: '456',
    lead_ads: ads.validate(settings())
  },
  secrets: {
    access_token: 'PRIVATE_TOKEN',
    app_secret: 'PRIVATE_SECRET'
  }
});
const lead = fields => ({
  id: '777',
  field_data: Object.entries(fields).map(([name, value]) => ({
    name,
    values: [value]
  }))
});
test('all future forms are accepted only for connected, enabled tenant Pages', () => {
  const r = row();
  assert(ads.allows(r, '123', '999'));
  assert(!ads.allows(r, '321', '999'));
  r.enabled = 0;
  assert(!ads.allows(r, '123', '999'));
  r.enabled = 1;
  r.config.lead_ads.form_mode = 'selected';
  r.config.lead_ads.selected_form_ids = ['555'];
  assert(!ads.allows(r, '123', '999'));
  assert(ads.allows(r, '123', '555'));
});
test('mapping aliases, split names, optional answers and form overrides', () => {
  const s = ads.validate(settings());
  let result = ads.mapLead(lead({
    first_name: 'Test',
    last_name: 'Customer',
    phone_number: '+91 98765 43210',
    city: 'Delhi',
    required_kw: '5 kW'
  }), s, '555');
  assert.equal(result.customer_name, 'Test Customer');
  assert.equal(result.mobile_number, '+919876543210');
  assert.equal(result.required_kw, 5);
  s.mapping.customer_name = 'your_contact';
  s.forms['555'] = {
    mapping: ads.mapping({
      customer_name: ''
    })
  };
  result = ads.mapLead(lead({
    your_contact: 'Mapped',
    phone_number: '9876543210'
  }), s, '555');
  assert.equal(result.customer_name, 'Mapped');
  s.forms['555'].mapping = {
    customer_name: 'special_name',
    city: '__ignore__'
  };
  result = ads.mapLead(lead({
    special_name: 'Override',
    phone_number: '9876543210',
    city: 'Delhi'
  }), s, '555');
  assert.equal(result.customer_name, 'Override');
  assert.equal(result.city, null);
  assert.throws(() => ads.mapLead(lead({
    full_name: 'Missing phone'
  }), s, '555'), /mapping/);
});
test('settings reject malformed mappings, duplicate Pages and foreign forms', () => {
  assert.throws(() => ads.mapping({
    mobile_number: '__ignore__'
  }));
  assert.throws(() => ads.mapping({
    unknown: 'email'
  }));
  assert.throws(() => ads.validate({
    ...settings(),
    forms: []
  }));
  assert.throws(() => ads.validate({
    ...settings(),
    pages: [{
      id: '123'
    }, {
      id: '123'
    }]
  }));
  assert.throws(() => ads.validate({
    ...settings(),
    forms: {
      '444': {
        page_id: '999'
      }
    }
  }));
  assert.throws(() => ads.validate({
    ...settings(),
    forms: {
      '444': null
    }
  }));
});
test('connection public data excludes provider secrets and page tokens', () => {
  const r = row();
  r.secrets.page_tokens = {
    '123': 'PAGE_SECRET'
  };
  const pub = JSON.stringify(ads.publicConnection(r));
  for (const secret of ['PRIVATE_TOKEN', 'PRIVATE_SECRET', 'PAGE_SECRET']) assert(!pub.includes(secret));
  assert.equal(ads.publicConnection(r).has_access_token, true);
});
test('Graph requests use fixed origin, Bearer auth and safe errors; subscriptions preserve own fields', async () => {
  const original = global.fetch,
    r = row();
  const requests = [];
  try {
    global.fetch = async (url, options) => {
      requests.push({
        url: String(url),
        options
      });
      return {
        ok: true,
        json: async () => options.method === 'POST' ? {
          success: true
        } : {
          data: [{
            id: '456',
            subscribed_fields: ['messages']
          }, {
            id: '999',
            subscribed_fields: ['feed']
          }]
        }
      };
    };
    await ads.subscribe(r, '123');
    const post = requests.at(-1);
    assert.equal(new URL(post.url).origin, 'https://graph.facebook.com');
    assert.equal(post.options.headers.Authorization, 'Bearer PRIVATE_TOKEN');
    assert.equal(new URLSearchParams(post.options.body).get('subscribed_fields'), 'messages,leadgen');
    await assert.rejects(() => ads.graph(r, 'https://evil.test'), /Invalid Meta resource/);
    await assert.rejects(() => ads.pages(r, 1, 'https://evil.test'), /cursor/);
    r.config.app_id = '';
    await assert.rejects(() => ads.subscribe(r, '123'), /App ID/);
    global.fetch = async () => ({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          code: 190,
          message: 'PRIVATE_TOKEN'
        }
      })
    });
    await assert.rejects(() => ads.graph(r, '123'), e => e.status === 400 && !e.message.includes('PRIVATE_TOKEN') && e.message.includes('expired'));
  } finally {
    global.fetch = original;
  }
});
test('Page discovery returns tenant-bound encrypted tickets without plain access tokens', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        data: [{
          id: '123',
          name: 'Client Page',
          access_token: 'PAGE_PRIVATE'
        }]
      })
    });
    const result = await ads.pages(row(), 9);
    assert(!JSON.stringify(result).includes('PAGE_PRIVATE'));
    assert.equal(security.decrypt(result.ticket, '9:meta-pages').tokens['123'], 'PAGE_PRIVATE');
    assert.throws(() => security.decrypt(result.ticket, '10:meta-pages'));
  } finally {
    global.fetch = original;
  }
});
test('stale configuration cannot overwrite a concurrent save', async () => {
  const r = row();
  const stored = {
    ...r,
    config_json: JSON.stringify(r.config),
    secrets_encrypted: security.encrypt(r.secrets, '9:meta_ads')
  };
  const db = {
    query: async () => [[stored]]
  };
  await assert.rejects(() => ads.save(db, 9, {
    version: 'stale',
    settings: settings()
  }), e => e.status === 409);
});
