var fetch = require('node-fetch');

var UTMIFY_TOKEN = 'fp3Sm2A3e8nqlFlR9BxM68JqICiUQODCWUrG';
var FB_PIXEL = '4845119379089862';
var FB_TOKEN = process.env.FB_TOKEN || '';
async function sendFBEvent(evName, val, evId) {
  if (!FB_TOKEN) return;
  try {
    await fetch('https://graph.facebook.com/v18.0/' + FB_PIXEL + '/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [{ event_name: evName, event_time: Math.floor(Date.now() / 1000), event_id: evId, action_source: 'website', custom_data: { value: val, currency: 'BRL', content_type: 'product' } }],
        access_token: FB_TOKEN
      })
    });
  } catch(e) { console.log('FB err:', e.message); }
}
async function sendUtmify(orderId, valCents) {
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
  try {
    await fetch('https://api.utmify.com.br/api-credentials/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-token': UTMIFY_TOKEN },
      body: JSON.stringify(body)
    });
  } catch(e) { console.log('Utmify err:', e.message); }
}

function getInfo(charge, key) {
  if (!charge.additionalInfo) return '';
  for (var i = 0; i < charge.additionalInfo.length; i++) {
    if (charge.additionalInfo[i].key === key) return charge.additionalInfo[i].value || '';
  }
  return '';
}

function isFacebook(src) {
  if (!src) return false;
  var s = src.toLowerCase();
  return s.indexOf('facebook') >= 0 || s.indexOf('fb') >= 0 || s.indexOf('meta') >= 0 || s.indexOf('ig') >= 0 || s.indexOf('instagram') >= 0;
}

function isTikTok(src) {
  if (!src) return false;
  var s = src.toLowerCase();
  return s.indexOf('tiktok') >= 0 || s.indexOf('tt') >= 0 || s.indexOf('bytedance') >= 0;
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body;
    if (body && body.event === 'OPENPIX:CHARGE_COMPLETED' && body.charge) {
      var cid = body.charge.correlationID || body.charge.identifier || '';
      var amt = (body.charge.value || 0) / 100;
      var utmSource = getInfo(body.charge, 'utm_source');
      console.log('Webhook received: ' + cid + ' amt=' + amt + ' utm_source=' + utmSource);

      if (isFacebook(utmSource) || (!isTikTok(utmSource) && utmSource !== 'unknown')) {
        await sendUtmify(cid, body.charge.value || 0);
        await sendFBEvent('Purchase', amt, 'pay_' + cid);
        console.log('Fired Utmify+FB for: ' + cid);
      } else {
        console.log('Skipped Utmify (not Facebook): ' + cid + ' src=' + utmSource);
      }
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
