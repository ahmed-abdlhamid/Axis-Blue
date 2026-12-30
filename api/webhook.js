import { createHmac, timingSafeEqual } from 'node:crypto';

function stringifyField(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

// Official 20-field order for Paymob Transaction Processed Callback (POST) HMAC-SHA512.
function buildHmacMessage(obj) {
  const fields = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    obj.order?.id,
    obj.owner,
    obj.pending,
    obj.source_data?.pan,
    obj.source_data?.sub_type,
    obj.source_data?.type,
    obj.success
  ];
  return fields.map(stringifyField).join('');
}

function verifyPaymobHmac(obj, receivedHmac, secret) {
  if (!obj || !receivedHmac || !secret) return false;
  const message = buildHmacMessage(obj);
  const expected = createHmac('sha512', secret).update(message).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(String(receivedHmac).trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return timingSafeEqual(expectedBuf, receivedBuf);
}

function resolveStatuses(obj) {
  if (obj.is_refunded) return { payment_status: 'refunded', order_status: 'refunded' };
  if (obj.is_voided) return { payment_status: 'voided', order_status: 'cancelled' };
  if (obj.pending) return { payment_status: 'pending', order_status: 'pending' };
  if (obj.success && !obj.error_occured) return { payment_status: 'paid', order_status: 'confirmed' };
  return { payment_status: 'failed', order_status: 'cancelled' };
}

function getSupabaseBase(rawUrl) {
  try {
    return new URL(String(rawUrl || '').trim()).origin;
  } catch {
    return String(rawUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1.*$/i, '');
  }
}

function supabaseHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: process.env.SUPABASE_SECRET_KEY || ''
  };
}

async function sendTelegramAlert({ orderNumber, paymentStatus, amountCents, currency, transactionId }) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;

  const amount = (Number(amountCents || 0) / 100).toFixed(2);
  const text = [
    `AXIS Blue Order Update`,
    `Order: ${orderNumber}`,
    `Status: ${paymentStatus.toUpperCase()}`,
    `Amount: ${amount} ${currency || 'EGP'}`,
    `Paymob Txn: ${transactionId ?? 'N/A'}`
  ].join('\n');

  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  }).catch(err => {
    console.warn('Telegram alert failed:', err);
  });
}

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const { PAYMOB_HMAC_SECRET, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!PAYMOB_HMAC_SECRET || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return sendJson(res, 500, { error: 'Webhook server configuration is incomplete.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON body.' });
    }
  }

  const obj = body?.obj;
  let receivedHmac = req.query?.hmac;
  if (!receivedHmac && req.url) {
    try {
      const parsedUrl = new URL(req.url, 'https://axisblue.vercel.app');
      receivedHmac = parsedUrl.searchParams.get('hmac');
    } catch {
      // ignore URL parse error
    }
  }

  if (!verifyPaymobHmac(obj, receivedHmac, PAYMOB_HMAC_SECRET)) {
    console.warn('Invalid Paymob HMAC signature.');
    return sendJson(res, 401, { error: 'Invalid HMAC signature.' });
  }

  const { payment_status: paymentStatus, order_status: orderStatus } = resolveStatuses(obj);
  const orderNumber =
    obj.order?.merchant_order_id ||
    obj.merchant_order_id ||
    obj.payment_key_claims?.extra?.special_reference ||
    '';

  if (!orderNumber) {
    console.warn('Paymob webhook missing merchant_order_id for transaction:', obj.id);
    return sendJson(res, 200, { ok: true, skipped: 'missing merchant_order_id' });
  }

  const supabaseBase = getSupabaseBase(SUPABASE_URL);
  const nowIso = new Date().toISOString();
  const paymentMethod = obj.source_data?.sub_type || obj.source_data?.type || null;

  const updatePayload = {
    payment_status: paymentStatus,
    order_status: orderStatus,
    gateway: 'paymob',
    gateway_transaction_id: String(obj.id),
    gateway_order_id: obj.order?.id ? String(obj.order.id) : null,
    payment_method: paymentMethod,
    raw_webhook: body,
    updated_at: nowIso,
    ...(paymentStatus === 'paid' ? { paid_at: nowIso } : {})
  };

  try {
    const updateRes = await fetch(
      `${supabaseBase}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`,
      {
        method: 'PATCH',
        headers: supabaseHeaders(),
        body: JSON.stringify(updatePayload)
      }
    );

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      console.error('Supabase order update failed:', updateRes.status, errText);
      return sendJson(res, 502, { error: 'Failed to update order status.' });
    }
  } catch (error) {
    console.error('Supabase webhook update error:', error);
    return sendJson(res, 502, { error: 'Database update error.' });
  }

  // Optional Telegram alert (inactive until TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID are set).
  await sendTelegramAlert({
    orderNumber,
    paymentStatus,
    amountCents: obj.amount_cents,
    currency: obj.currency,
    transactionId: obj.id
  });

  return sendJson(res, 200, {
    ok: true,
    order_number: orderNumber,
    payment_status: paymentStatus,
    order_status: orderStatus
  });
}
