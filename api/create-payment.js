import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let catalogMapCache = null;

function getCatalogMap() {
  if (catalogMapCache) return catalogMapCache;
  const raw = readFileSync(join(process.cwd(), 'catalog.json'), 'utf8');
  const items = JSON.parse(raw);
  const map = new Map();
  for (const item of items) {
    map.set(item.id, item);
  }
  catalogMapCache = map;
  return map;
}

function getIntegrationIds() {
  const raw = process.env.PAYMOB_INTEGRATION_IDS || '';
  return raw
    .split(',')
    .map(value => Number.parseInt(value.trim(), 10))
    .filter(value => Number.isInteger(value) && value > 0);
}

function supabaseHeaders(extra = {}) {
  const secretKey = process.env.SUPABASE_SECRET_KEY || '';
  return {
    'Content-Type': 'application/json',
    apikey: secretKey,
    ...extra
  };
}

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function cleanText(value, maxLength = 200) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function normalizeEgyptPhone(value) {
  const digits = String(value ?? '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('20')) return `+${digits}`;
  if (digits.startsWith('0')) return `+2${digits}`;
  return digits;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const {
    SUPABASE_URL,
    SUPABASE_SECRET_KEY,
    PAYMOB_SECRET_KEY,
    PAYMOB_PUBLIC_KEY,
    SITE_URL
  } = process.env;

  const integrationIds = getIntegrationIds();
  if (
    !SUPABASE_URL ||
    !SUPABASE_SECRET_KEY ||
    !PAYMOB_SECRET_KEY ||
    !PAYMOB_PUBLIC_KEY ||
    integrationIds.length === 0
  ) {
    return sendJson(res, 500, {
      error: 'Server payment configuration is incomplete.'
    });
  }

  let payload = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON request body.' });
    }
  }

  const lang = payload?.lang === 'en' ? 'en' : 'ar';
  const rawItems = Array.isArray(payload?.items) ? payload.items : [];
  if (rawItems.length === 0 || rawItems.length > 50) {
    return sendJson(res, 400, {
      error: lang === 'en' ? 'Cart is empty.' : 'السلة فارغة.'
    });
  }

  const customer = payload?.customer || {};
  const firstName = cleanText(customer.first_name, 80);
  const lastName = cleanText(customer.last_name, 80);
  const email = cleanText(customer.email, 160);
  const phone = normalizeEgyptPhone(customer.phone);
  const city = cleanText(customer.city, 80);
  const address = cleanText(customer.address, 250);
  const notes = cleanText(customer.notes, 500);

  if (
    !firstName ||
    !lastName ||
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    phone.length < 10 ||
    !city ||
    !address
  ) {
    return sendJson(res, 400, {
      error:
        lang === 'en'
          ? 'Please complete all required customer details.'
          : 'يُرجى استكمال جميع بيانات العميل المطلوبة.'
    });
  }

  const merged = new Map();
  for (const entry of rawItems) {
    const id = cleanText(entry?.id, 64);
    const qty = Number.parseInt(entry?.qty, 10);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      return sendJson(res, 400, {
        error: lang === 'en' ? 'Invalid cart item.' : 'بيانات أحد المنتجات غير صحيحة.'
      });
    }
    merged.set(id, (merged.get(id) || 0) + qty);
  }

  let catalogMap;
  try {
    catalogMap = getCatalogMap();
  } catch (error) {
    console.error('Failed to read catalog.json:', error);
    return sendJson(res, 500, { error: 'Unable to load product catalog.' });
  }

  const orderItems = [];
  const paymobItems = [];
  let totalAmountCents = 0;

  for (const [productId, quantity] of merged.entries()) {
    const product = catalogMap.get(productId);
    if (!product) {
      return sendJson(res, 400, {
        error:
          lang === 'en'
            ? `Product not found: ${productId}`
            : `المنتج غير موجود: ${productId}`
      });
    }
    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return sendJson(res, 400, {
        error:
          lang === 'en'
            ? `Price is not configured for ${product.nameEn}.`
            : `السعر غير محدد بعد للمنتج: ${product.name}`
      });
    }

    const unitAmountCents = Math.round(unitPrice * 100);
    const lineTotalCents = unitAmountCents * quantity;
    totalAmountCents += lineTotalCents;

    orderItems.push({
      product_id: product.id,
      product_code: product.code || '',
      product_name: lang === 'en' ? product.nameEn : product.name,
      unit_amount_cents: unitAmountCents,
      quantity,
      line_total_cents: lineTotalCents
    });

    paymobItems.push({
      name: cleanText(product.nameEn || product.name, 100),
      amount: unitAmountCents,
      description: cleanText(product.code || product.category || 'Pool equipment', 150),
      quantity
    });
  }

  const merchantOrderId = `AX-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const siteUrl = (SITE_URL || 'https://axisblue.vercel.app').replace(/\/+$/, '');
  const notificationUrl = `${siteUrl}/api/webhook`;
  const redirectionUrl = `${siteUrl}/${lang === 'en' ? 'en-payment-status.html' : 'payment-status.html'}`;
  let supabaseBase = '';
  try {
    supabaseBase = new URL(SUPABASE_URL.trim()).origin;
  } catch {
    supabaseBase = SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/rest\/v1.*$/i, '');
  }
  const paymobBase = (process.env.PAYMOB_BASE_URL || 'https://accept.paymob.com').replace(/\/+$/, '');

  // 1) Save pending order in Supabase (sb_secret_... in apikey header only).
  let savedOrder = null;
  try {
    const orderRes = await fetch(`${supabaseBase}/rest/v1/orders`, {
      method: 'POST',
      headers: supabaseHeaders({ Prefer: 'return=representation' }),
      body: JSON.stringify({
        merchant_order_id: merchantOrderId,
        status: 'pending',
        currency: 'EGP',
        amount_cents: totalAmountCents,
        customer_name: `${firstName} ${lastName}`,
        customer_email: email,
        customer_phone: phone,
        shipping_city: city,
        shipping_address: address,
        notes: notes || null,
        language: lang
      })
    });

    if (!orderRes.ok) {
      const errBody = await orderRes.text();
      console.error('Supabase insert order failed:', orderRes.status, errBody);
      return sendJson(res, 502, {
        error: lang === 'en' ? 'Could not create order record.' : 'تعذّر حفظ الطلب.'
      });
    }

    const inserted = await orderRes.json();
    savedOrder = Array.isArray(inserted) ? inserted[0] : inserted;

    if (savedOrder?.id) {
      const itemsRes = await fetch(`${supabaseBase}/rest/v1/order_items`, {
        method: 'POST',
        headers: supabaseHeaders(),
        body: JSON.stringify(
          orderItems.map(item => ({
            order_id: savedOrder.id,
            product_id: item.product_id,
            product_code: item.product_code,
            product_name: item.product_name,
            unit_price_cents: item.unit_amount_cents,
            quantity: item.quantity,
            line_total_cents: item.line_total_cents
          }))
        )
      });

      if (!itemsRes.ok) {
        const itemsErr = await itemsRes.text();
        console.error('Supabase insert order_items failed:', itemsRes.status, itemsErr);
      }
    }
  } catch (error) {
    console.error('Supabase error during order creation:', error);
    return sendJson(res, 502, {
      error: lang === 'en' ? 'Database connection error.' : 'خطأ في الاتصال بقاعدة البيانات.'
    });
  }

  // 2) Create Paymob Intention.
  try {
    const paymobRes = await fetch(`${paymobBase}/v1/intention/`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${PAYMOB_SECRET_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: totalAmountCents,
        currency: 'EGP',
        payment_methods: integrationIds,
        items: paymobItems,
        billing_data: {
          apartment: 'NA',
          first_name: firstName,
          last_name: lastName,
          street: address,
          building: 'NA',
          phone_number: phone,
          city,
          country: 'EG',
          email,
          floor: 'NA',
          state: city
        },
        special_reference: merchantOrderId,
        notification_url: notificationUrl,
        redirection_url: redirectionUrl
      })
    });

    const paymobData = await paymobRes.json();
    if (!paymobRes.ok || !paymobData?.client_secret) {
      console.error('Paymob intention error:', paymobRes.status, paymobData);
      await fetch(
        `${supabaseBase}/rest/v1/orders?merchant_order_id=eq.${encodeURIComponent(merchantOrderId)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({ status: 'failed' })
        }
      ).catch(() => {});

      return sendJson(res, 502, {
        error:
          lang === 'en'
            ? 'Could not initialize payment gateway.'
            : 'تعذّر بدء عملية الدفع عبر بوابة Paymob.'
      });
    }

    const clientSecret = paymobData.client_secret;
    const paymobIntentionId = paymobData.id || null;

    if (paymobIntentionId) {
      await fetch(
        `${supabaseBase}/rest/v1/orders?merchant_order_id=eq.${encodeURIComponent(merchantOrderId)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({
            paymob_intention_id: String(paymobIntentionId)
          })
        }
      ).catch(err => {
        console.warn('Could not store paymob_intention_id:', err);
      });
    }

    const checkoutUrl = `${paymobBase}/unifiedcheckout/?publicKey=${encodeURIComponent(
      PAYMOB_PUBLIC_KEY
    )}&clientSecret=${encodeURIComponent(clientSecret)}`;

    return sendJson(res, 200, {
      order_id: merchantOrderId,
      amount_cents: totalAmountCents,
      currency: 'EGP',
      checkout_url: checkoutUrl
    });
  } catch (error) {
    console.error('Paymob fetch error:', error);
    return sendJson(res, 502, {
      error:
        lang === 'en'
          ? 'Payment gateway is temporarily unavailable.'
          : 'بوابة الدفع غير متاحة مؤقتًا.'
    });
  }
}
