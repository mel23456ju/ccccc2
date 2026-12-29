var fetch = require('node-fetch');

var TT_PIXEL = 'DC9PMVRC77UF4ENNDMP0';
var TT_TOKEN = 'e298eee00298492a050a139451e9df25252beb13';
function sendTTEvent(evt, eid, val, cid, cname) {
  fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
    body: JSON.stringify({ event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, properties: { contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] })
  }).catch(function() {});
}

var cachedToken = null;
var tokenExpiry = 0;

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;
  var pk = process.env.SAFEPAY_PK;
  var sk = process.env.SAFEPAY_SK;
  var resp = await fetch('https://api-payment.safefypay.com.br/v1/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grantType: 'client_credentials', publicKey: pk, secretKey: sk })
  });
  var json = await resp.json();
  if (!resp.ok || !json.data || !json.data.accessToken) throw new Error('Auth failed');
  cachedToken = json.data.accessToken;
  tokenExpiry = Date.now() + (json.data.expiresIn - 60) * 1000;
  return cachedToken;
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body;
    if (body && body.type === 'payment.completed' && body.data && body.data.id) {
      var amt = (body.data.amount || 0) / 100;
      sendTTEvent('CompletePayment', 'pay_' + body.data.id, amt, 'donation', 'Doacao Instituto Bom Jesus');
    }
    return res.status(200).json({ received: true });
  }

  var txId = req.query.id;
  if (!txId) {
    return res.status(200).json({ status: 'PENDING' });
  }

  try {
    var token = await getToken();
    var resp = await fetch('https://api-payment.safefypay.com.br/v1/transactions/' + txId, {
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      }
    });
    var json = await resp.json();
    if (!resp.ok || !json.data) {
      return res.status(200).json({ status: 'PENDING' });
    }
    return res.status(200).json({ status: json.data.status, amount: json.data.amount });
  } catch (err) {
    return res.status(200).json({ status: 'PENDING' });
  }
};
