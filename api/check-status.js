var fetch = require('node-fetch');

var TT_PIXEL = 'DC9PMVRC77UF4ENNDMP0';
var TT_TOKEN = 'e298eee00298492a050a139451e9df25252beb13';
var UTMIFY_TOKEN = 'fp3Sm2A3e8nqlFlR9BxM68JqICiUQODCWUrG';
function sendTTEvent(evt, eid, val, cid, cname) {
  fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
    body: JSON.stringify({ event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, properties: { contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] })
  }).catch(function() {});
}
function sendUtmify(orderId, status, val) {
  var body = {
    orderId: orderId,
    platform: 'custom',
    paymentMethod: 'pix',
    status: status,
    currency: 'BRL',
    value: val,
    createdAt: new Date().toISOString(),
    approvedDate: new Date().toISOString(),
    customer: { name: 'Doador Anonimo' }
  };
  fetch('https://api.utmify.com.br/api-credentials/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-token': UTMIFY_TOKEN },
    body: JSON.stringify(body)
  }).catch(function() {});
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body;
    if (body && body.event === 'OPENPIX:CHARGE_COMPLETED' && body.charge) {
      var amt = (body.charge.value || 0) / 100;
      var cid = body.charge.correlationID || body.charge.identifier || '';
      sendTTEvent('CompletePayment', 'pay_' + cid, amt, 'donation', 'Doacao Instituto Bom Jesus');
      sendUtmify(cid, 'approved', amt);
    }
    return res.status(200).json({ received: true });
  }

  var corrId = req.query.id;
  if (!corrId) {
    return res.status(200).json({ status: 'PENDING' });
  }

  var appId = process.env.WOOVI_APPID;
  if (!appId) {
    return res.status(200).json({ status: 'PENDING' });
  }

  try {
    var resp = await fetch('https://api.woovi.com/api/v1/charge/' + corrId, {
      headers: {
        'Authorization': appId,
        'Content-Type': 'application/json'
      }
    });
    var json = await resp.json();
    if (!resp.ok || !json.charge) {
      return res.status(200).json({ status: 'PENDING' });
    }
    return res.status(200).json({ status: json.charge.status, amount: json.charge.value });
  } catch (err) {
    return res.status(200).json({ status: 'PENDING' });
  }
};
