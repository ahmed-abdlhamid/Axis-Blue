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
  if (obj.is_refunded) return { payment_status: 'refunded', order_status: 'cancelled' };
  if (obj.is_voided) return { payment_status: 'cancelled', order_status: 'cancelled' };
  if (obj.pending) return { payment_status: 'pending', order_status: 'new' };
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

function formatPaymentStatusAr(status) {
  const map = {
    paid: '✅ مدفوع (Paid)',
    pending: '⏳ قيد المراجعة (Pending)',
    failed: '❌ فشل الدفع (Failed)',
    cancelled: '🚫 ملغي (Cancelled)',
    refunded: '↩️ مسترد (Refunded)'
  };
  return map[status] || String(status || '').toUpperCase();
}

async function sendTelegramAlert({
  orderNumber,
  paymentStatus,
  amountCents,
  currency,
  transactionId,
  customer,
  items,
  warning
}) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;

  const amount = (Number(amountCents || 0) / 100).toFixed(2);
  const lines = [
    `🛒 طلب جديد — AXIS Blue`,
    `رقم الطلب: ${orderNumber}`,
    `الحالة: ${formatPaymentStatusAr(paymentStatus)}`,
    `المبلغ: ${amount} ${currency || 'EGP'}`
  ];

  if (customer?.customer_name) lines.push(`العميل: ${customer.customer_name}`);
  if (customer?.customer_phone) lines.push(`الهاتف: ${customer.customer_phone}`);
  const locationParts = [customer?.shipping_city, customer?.shipping_address].filter(Boolean);
  if (locationParts.length > 0) lines.push(`العنوان: ${locationParts.join(' — ')}`);

  if (Array.isArray(items) && items.length > 0) {
    lines.push('', 'المنتجات:');
    items.forEach((item, index) => {
      const code = item.product_code ? ` (${item.product_code})` : '';
      const qty = Number(item.quantity || 1);
      const lineTotal = Number(item.line_total_egp || 0).toFixed(2);
      lines.push(`${index + 1}. ${item.product_name}${code} × ${qty} — ${lineTotal} EGP`);
    });
  }

  lines.push('', `Paymob Txn: ${transactionId ?? 'N/A'}`);
  if (warning) lines.push(`⚠️ تحذير: ${warning}`);

  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: lines.join('\n') })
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

  let { payment_status: paymentStatus, order_status: orderStatus } = resolveStatuses(obj);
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
  const orderQueryUrl = `${supabaseBase}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`;

  // 1) Fetch existing order (plus customer details for Telegram alert).
  let existingOrder = null;
  try {
    const lookupRes = await fetch(
      `${orderQueryUrl}&select=id,order_number,customer_name,customer_phone,shipping_city,shipping_address,total_egp,currency,payment_status,order_status,gateway_transaction_id&limit=1`,
      { method: 'GET', headers: supabaseHeaders() }
    );
    if (!lookupRes.ok) {
      const lookupErr = await lookupRes.text();
      console.error('Supabase order lookup failed:', lookupRes.status, lookupErr);
      return sendJson(res, 502, { error: 'Failed to read order record.' });
    }
    const rows = await lookupRes.json();
    existingOrder = Array.isArray(rows) ? rows[0] : null;
  } catch (error) {
    console.error('Supabase webhook lookup error:', error);
    return sendJson(res, 502, { error: 'Database lookup error.' });
  }

  if (!existingOrder) {
    console.warn('Paymob webhook order not found:', orderNumber);
    return sendJson(res, 200, { ok: true, skipped: 'order_not_found' });
  }

  // 2) Idempotency: ignore duplicate paid callbacks (or already processed identical transaction).
  const incomingTxnId = String(obj.id);
  if (
    existingOrder.payment_status === 'paid' &&
    (paymentStatus === 'paid' || paymentStatus === 'pending' || paymentStatus === 'failed')
  ) {
    return sendJson(res, 200, { ok: true, idempotent: true, order_number: orderNumber });
  }
  if (
    existingOrder.gateway_transaction_id === incomingTxnId &&
    existingOrder.payment_status === paymentStatus
  ) {
    return sendJson(res, 200, { ok: true, idempotent: true, order_number: orderNumber });
  }

  // 3) Amount & currency integrity check before confirming a paid order.
  let warning = null;
  if (paymentStatus === 'paid') {
    const expectedCents = Math.round(Number(existingOrder.total_egp) * 100);
    const receivedCents = Number(obj.amount_cents);
    const expectedCurrency = String(existingOrder.currency || 'EGP').toUpperCase();
    const receivedCurrency = String(obj.currency || '').toUpperCase();

    if (expectedCurrency !== receivedCurrency || expectedCents !== receivedCents) {
      warning = `Amount/currency mismatch: expected ${expectedCents} ${expectedCurrency}, got ${receivedCents} ${receivedCurrency}`;
      console.error('Paymob webhook mismatch for order', orderNumber, warning);
      paymentStatus = 'failed';
      orderStatus = 'cancelled';
    }
  }

  const nowIso = new Date().toISOString();
  const paymentMethod = obj.source_data?.sub_type || obj.source_data?.type || null;

  const updatePayload = {
    payment_status: paymentStatus,
    order_status: orderStatus,
    gateway: 'paymob',
    gateway_transaction_id: incomingTxnId,
    gateway_order_id: obj.order?.id ? String(obj.order.id) : null,
    payment_method: paymentMethod,
    raw_webhook: body,
    updated_at: nowIso,
    ...(paymentStatus === 'paid' ? { paid_at: nowIso } : {})
  };

  try {
    const updateRes = await fetch(orderQueryUrl, {
      method: 'PATCH',
      headers: supabaseHeaders(),
      body: JSON.stringify(updatePayload)
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      console.error('Supabase order update failed:', updateRes.status, errText);
      return sendJson(res, 502, { error: 'Failed to update order status.' });
    }
  } catch (error) {
    console.error('Supabase webhook update error:', error);
    return sendJson(res, 502, { error: 'Database update error.' });
  }

  // 4) Fetch order_items so Telegram alert includes every product & quantity.
  let orderItems = [];
  if (existingOrder.id && process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    try {
      const itemsRes = await fetch(
        `${supabaseBase}/rest/v1/order_items?order_id=eq.${encodeURIComponent(existingOrder.id)}&select=product_name,product_code,quantity,line_total_egp`,
        { method: 'GET', headers: supabaseHeaders() }
      );
      if (itemsRes.ok) {
        const fetched = await itemsRes.json();
        if (Array.isArray(fetched)) orderItems = fetched;
      }
    } catch (err) {
      console.warn('Could not load order_items for Telegram alert:', err);
    }
  }

  await sendTelegramAlert({
    orderNumber,
    paymentStatus,
    amountCents: obj.amount_cents,
    currency: obj.currency,
    transactionId: obj.id,
    customer: existingOrder,
    items: orderItems,
    warning
  });

  return sendJson(res, 200, {
    ok: true,
    order_number: orderNumber,
    payment_status: paymentStatus,
    order_status: orderStatus,
    ...(warning ? { mismatch: true } : {})
  });
}
