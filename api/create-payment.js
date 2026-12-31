import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let catalogMapCache = null;

// Lightweight per-instance fallback rate limit store (used when Upstash Redis isn't configured).
const memoryRateStore = new Map();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SEC = 60;

function getClientIp(req) {
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

async function checkRateLimit(ip) {
  const key = `axis:rl:checkout:${ip}`;
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Distributed rate limit via Upstash Redis REST API (optional, zero npm deps).
  if (upstashUrl && upstashToken) {
    try {
      const base = upstashUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, RATE_LIMIT_WINDOW_SEC, 'NX']
        ])
      });
      if (res.ok) {
        const data = await res.json();
        const count = Number(data?.[0]?.result || 0);
        return { allowed: count <= RATE_LIMIT_MAX, count };
      }
    } catch (error) {
      console.warn('Upstash rate limit check failed, falling back to memory:', error);
    }
  }

  // Fallback in-memory sliding window per serverless instance.
  const now = Date.now();
  const windowMs = RATE_LIMIT_WINDOW_SEC * 1000;
  const timestamps = (memoryRateStore.get(key) || []).filter(ts => now - ts < windowMs);
  timestamps.push(now);
  memoryRateStore.set(key, timestamps);

  // Periodic cleanup to avoid unbounded memory growth on warm instances.
  if (memoryRateStore.size > 500) {
    for (const [k, list] of memoryRateStore.entries()) {
      const fresh = list.filter(ts => now - ts < windowMs);
      if (fresh.length === 0) memoryRateStore.delete(k);
      else memoryRateStore.set(k, fresh);
    }
  }

  return { allowed: timestamps.length <= RATE_LIMIT_MAX, count: timestamps.length };
}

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

function getSupabaseBase(rawUrl) {
  try {
    return new URL(String(rawUrl || '').trim()).origin;
  } catch {
    return String(rawUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1.*$/i, '');
  }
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

  // Rate limit per IP before touching Supabase or Paymob.
  const clientIp = getClientIp(req);
  const rate = await checkRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(RATE_LIMIT_WINDOW_SEC));
    return sendJson(res, 429, {
      error: 'Too many requests. Please wait a minute and try again.'
    });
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
      product_code: product.code || null,
      product_name: lang === 'en' ? product.nameEn : product.name,
      unit_price_egp: unitAmountCents / 100,
      quantity,
      line_total_egp: lineTotalCents / 100
    });

    paymobItems.push({
      name: cleanText(product.nameEn || product.name, 100),
      amount: unitAmountCents,
      description: cleanText(product.code || product.category || 'Pool equipment', 150),
      quantity
    });
  }

  const subtotalEgp = totalAmountCents / 100;
  const shippingEgp = 0;
  const totalEgp = subtotalEgp + shippingEgp;
  const orderNumber = `AX-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const siteUrl = (SITE_URL || 'https://axisblue.vercel.app').replace(/\/+$/, '');
  const notificationUrl = `${siteUrl}/api/webhook`;
  const redirectionUrl = `${siteUrl}/${lang === 'en' ? 'en-payment-status.html' : 'payment-status.html'}`;
  const supabaseBase = getSupabaseBase(SUPABASE_URL);
  const paymobBase = (process.env.PAYMOB_BASE_URL || 'https://accept.paymob.com').replace(/\/+$/, '');

  // 1) Save pending order in Supabase using exact table schema.
  let savedOrder = null;
  try {
    const orderRes = await fetch(`${supabaseBase}/rest/v1/orders`, {
      method: 'POST',
      headers: supabaseHeaders({ Prefer: 'return=representation' }),
      body: JSON.stringify({
        order_number: orderNumber,
        customer_name: `${firstName} ${lastName}`,
        customer_phone: phone,
        customer_email: email,
        shipping_address: address,
        shipping_city: city,
        notes: notes || null,
        subtotal_egp: subtotalEgp,
        shipping_egp: shippingEgp,
        total_egp: totalEgp,
        currency: 'EGP',
        gateway: 'paymob',
        payment_status: 'pending',
        order_status: 'new'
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
            unit_price_egp: item.unit_price_egp,
            quantity: item.quantity,
            line_total_egp: item.line_total_egp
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
        special_reference: orderNumber,
        notification_url: notificationUrl,
        redirection_url: redirectionUrl
      })
    });

    const paymobData = await paymobRes.json();
    if (!paymobRes.ok || !paymobData?.client_secret) {
      console.error('Paymob intention error:', paymobRes.status, paymobData);
      await fetch(
        `${supabaseBase}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({
            payment_status: 'failed',
            order_status: 'cancelled',
            updated_at: new Date().toISOString()
          })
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
        `${supabaseBase}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({
            gateway_order_id: String(paymobIntentionId),
            updated_at: new Date().toISOString()
          })
        }
      ).catch(err => {
        console.warn('Could not store gateway_order_id:', err);
      });
    }

    const checkoutUrl = `${paymobBase}/unifiedcheckout/?publicKey=${encodeURIComponent(
      PAYMOB_PUBLIC_KEY
    )}&clientSecret=${encodeURIComponent(clientSecret)}`;

    return sendJson(res, 200, {
      order_id: orderNumber,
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
