var fetch = require('node-fetch');

var TT_PIXEL = 'DC9PMVRC77UF4ENNDMP0';
var TT_TOKEN = 'e298eee00298492a050a139451e9df25252beb13';
var UTMIFY_TOKEN = 'fp3Sm2A3e8nqlFlR9BxM68JqICiUQODCWUrG';
function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
    body: JSON.stringify({ event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, user: { ip: ip || '', user_agent: ua || '' }, properties: { content_type: 'product', contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] })
  }).then(function(r){ return r.json(); }).then(function(j){ console.log('TT ' + evt + ':', j.code, j.message); }).catch(function(e){ console.log('TT err:', e.message); });
}
function sendUtmify(orderId, valCents) {
  var body = {
    orderId: orderId,
    platform: 'other',
    paymentMethod: 'pix',
    status: 'paid',
    currency: 'BRL',
    createdAt: new Date().toISOString(),
    approvedDate: new Date().toISOString(),
    customer: { name: 'Doador Anonimo', email: '', phone: '', document: '' },
    trackingParameters: { utm_source: '', utm_campaign: '', utm_medium: '', utm_content: '', utm_term: '' },
    commission: { totalPriceInCents: valCents, gatewayFeeInCents: 50, userCommissionInCents: valCents - 50 },
    products: [{ id: 'doacao_pix', name: 'Doacao PIX', planId: 'pix_ibj', planName: 'Doacao Instituto Bom Jesus', priceInCents: valCents, quantity: 1 }]
  };
  fetch('https://api.utmify.com.br/api-credentials/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-token': UTMIFY_TOKEN },
    body: JSON.stringify(body)
  }).catch(function() {});
}

function getInfo(charge, key) {
  if (!charge.additionalInfo) return '';
  for (var i = 0; i < charge.additionalInfo.length; i++) {
    if (charge.additionalInfo[i].key === key) return charge.additionalInfo[i].value || '';
  }
  return '';
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body;
    if (body && body.event === 'OPENPIX:CHARGE_COMPLETED' && body.charge) {
      var amt = (body.charge.value || 0) / 100;
      var cid = body.charge.correlationID || body.charge.identifier || '';
      var userIp = getInfo(body.charge, 'ip');
      var userUa = getInfo(body.charge, 'ua');
      var caso = getInfo(body.charge, 'caso') || 'donation';
      console.log('Webhook received: ' + cid + ' amt=' + amt + ' caso=' + caso);
      sendTTEvent('CompletePayment', 'pay_' + cid, amt, caso, 'Doacao Instituto Bom Jesus', userIp, userUa);
      sendUtmify(cid, body.charge.value || 0);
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
