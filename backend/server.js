import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { db } from './firebaseAdmin.js';

dotenv.config();

const app = express();
const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
];
const configuredOrigins = String(process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = Array.from(
  new Set(process.env.NODE_ENV === 'production' ? configuredOrigins : [...DEFAULT_DEV_ORIGINS, ...configuredOrigins])
);

app.use(
  cors(
    allowedOrigins.length
      ? {
          origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
              callback(null, true);
              return;
            }

            callback(new Error(`Origin ${origin} is not allowed by CORS.`));
          },
        }
      : undefined
  )
);
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_premium_key';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const BRANCH_ID = 'main-branch';
const PORT = process.env.PORT || 5000;

const HOLD_FEE_INR = Number(process.env.HOLD_FEE_INR || 99);
const HOLD_FEE_SUBUNITS = Math.round(HOLD_FEE_INR * 100);
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }

    req.user = user;
    next();
  });
};

const isRazorpayConfigured = () => Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);

const getRazorpayAuthHeader = () =>
  `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`;

const buildReceiptId = (salonId) => `hold_${String(salonId || 'sq').slice(-8)}_${Date.now().toString().slice(-10)}`.slice(0, 40);

const createQueueToken = (salonName) => {
  const prefix = (salonName || 'SQ')
    .replace(/[^a-z]/gi, '')
    .toUpperCase()
    .slice(0, 2)
    .padEnd(2, 'Q');

  return `${prefix}-${Math.floor(100 + Math.random() * 899)}`;
};

const createTicketPayload = ({ ticketId, salonName, customer, services, razorpayOrderId, razorpayPaymentId }) => {
  const normalizedServices = Array.isArray(services)
    ? services
        .filter((service) => service?.name && Number.isFinite(Number(service?.duration)))
        .map((service) => ({
          name: String(service.name).trim(),
          duration: Number(service.duration),
        }))
    : [];

  const totalDuration = normalizedServices.reduce((acc, service) => acc + service.duration, 0);

  return {
    id: ticketId,
    name: String(customer?.name || '').trim(),
    phone: String(customer?.phone || '').trim(),
    email: String(customer?.email || '').trim().toLowerCase(),
    services: normalizedServices.map((service) => service.name),
    totalDuration,
    token: createQueueToken(salonName),
    status: 'waiting',
    timestamp: Date.now(),
    salonName,
    payment: {
      status: 'paid',
      amount: HOLD_FEE_INR,
      amountSubunits: HOLD_FEE_SUBUNITS,
      currency: 'INR',
      method: 'Razorpay',
      reference: razorpayPaymentId,
      razorpayOrderId,
      razorpayPaymentId,
      paidAt: Date.now(),
      holdConfirmed: true,
    },
  };
};

const verifyRazorpaySignature = ({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
  const generatedSignature = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  return generatedSignature === razorpaySignature;
};

app.get('/api/payments/config', (_req, res) => {
  res.json({
    ready: isRazorpayConfigured(),
    holdFeeInr: HOLD_FEE_INR,
  });
});

app.post('/api/payments/create-order', async (req, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(500).json({
      error: 'Razorpay is not configured on the server. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to backend/.env.',
    });
  }

  const { salonId, salonName, customer, services } = req.body;

  if (!salonId || !salonName || !customer?.name || !customer?.phone || !Array.isArray(services) || services.length === 0) {
    return res.status(400).json({ error: 'Missing booking details for payment order creation.' });
  }

  try {
    const razorpayResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: getRazorpayAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: HOLD_FEE_SUBUNITS,
        currency: 'INR',
        receipt: buildReceiptId(salonId),
        notes: {
          salonId: String(salonId).slice(0, 256),
          salonName: String(salonName).slice(0, 256),
          customerName: String(customer.name).slice(0, 256),
          customerPhone: String(customer.phone).slice(0, 256),
          services: services.map((service) => service.name).join(', ').slice(0, 256),
        },
      }),
    });

    const data = await razorpayResponse.json();

    if (!razorpayResponse.ok) {
      console.error('Razorpay order creation failed:', data);
      return res.status(razorpayResponse.status).json({
        error: data?.error?.description || 'Failed to create Razorpay order.',
      });
    }

    return res.json({
      keyId: RAZORPAY_KEY_ID,
      orderId: data.id,
      amount: data.amount,
      currency: data.currency,
      holdFeeInr: HOLD_FEE_INR,
    });
  } catch (error) {
    console.error('Razorpay order creation error:', error);
    return res.status(500).json({ error: 'Unable to connect to Razorpay right now.' });
  }
});

app.post('/api/payments/verify-and-book', async (req, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(500).json({ error: 'Razorpay is not configured on the server.' });
  }

  const {
    salonId,
    salonName,
    customer,
    services,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
  } = req.body;

  if (
    !salonId ||
    !salonName ||
    !customer?.name ||
    !customer?.phone ||
    !Array.isArray(services) ||
    services.length === 0 ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature
  ) {
    return res.status(400).json({ error: 'Missing payment verification details.' });
  }

  if (!verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature })) {
    return res.status(400).json({ error: 'Payment signature verification failed.' });
  }

  try {
    const ticketRef = db.ref(`queue/${salonId}`).push();
    const ticketPayload = createTicketPayload({
      ticketId: ticketRef.key,
      salonName,
      customer,
      services,
      razorpayOrderId,
      razorpayPaymentId,
    });

    await ticketRef.set(ticketPayload);

    return res.json({
      success: true,
      ticketId: ticketRef.key,
      ticket: ticketPayload,
    });
  } catch (error) {
    console.error('Booking after payment failed:', error);
    return res.status(500).json({ error: 'Payment verified, but queue booking failed.' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;

  if (password === ADMIN_PASSWORD) {
    const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '12h' });
    return res.json({ token });
  }

  return res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/tickets/book', async (req, res) => {
  const { name, service } = req.body;

  if (!name || !service) {
    return res.status(400).json({ error: 'Name and service required' });
  }

  try {
    const stateRef = db.ref(`branches/${BRANCH_ID}/state`);

    const transactionResult = await stateRef.transaction((currentState) => {
      if (currentState === null) {
        return { lastToken: 1, currentServing: 0 };
      }
      currentState.lastToken = (currentState.lastToken || 0) + 1;
      return currentState;
    });

    if (!transactionResult.committed) {
      throw new Error('Transaction failed');
    }

    const newTokenNumber = transactionResult.snapshot.val().lastToken;
    const ticketId = `TKN-${newTokenNumber}`;

    const newTicket = {
      id: ticketId,
      number: newTokenNumber,
      name,
      service,
      status: 'waiting',
      timestamp: Date.now(),
    };

    await db.ref(`branches/${BRANCH_ID}/tickets/${ticketId}`).set(newTicket);
    return res.json({ success: true, ticket: newTicket });
  } catch (error) {
    console.error('Booking error:', error);
    return res.status(500).json({ error: 'Failed to book token' });
  }
});

app.post('/api/admin/next', authenticateToken, async (_req, res) => {
  try {
    const ticketsRef = db.ref(`branches/${BRANCH_ID}/tickets`);
    const stateRef = db.ref(`branches/${BRANCH_ID}/state`);

    const snapshot = await ticketsRef.orderByChild('status').equalTo('waiting').once('value');
    const tickets = snapshot.val();

    if (!tickets) {
      return res.json({ message: 'Queue is empty' });
    }

    let nextTicketId = null;
    let lowestNumber = Infinity;

    for (const [id, data] of Object.entries(tickets)) {
      if (data.number < lowestNumber) {
        lowestNumber = data.number;
        nextTicketId = id;
      }
    }

    await stateRef.update({ currentServing: lowestNumber });

    const allTicketsSnap = await ticketsRef.once('value');
    const allTickets = allTicketsSnap.val() || {};

    const updates = {};
    for (const [id, data] of Object.entries(allTickets)) {
      if (data.status === 'serving') {
        updates[`${id}/status`] = 'completed';
      }
    }
    updates[`${nextTicketId}/status`] = 'serving';

    await ticketsRef.update(updates);
    return res.json({ success: true, nextTicket: lowestNumber });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to call next' });
  }
});

app.post('/api/admin/reset', authenticateToken, async (_req, res) => {
  try {
    await db.ref(`branches/${BRANCH_ID}`).set({
      state: { currentServing: 0, lastToken: 0 },
      tickets: {},
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to reset queue' });
  }
});

app.listen(PORT, () => console.log(`Backend running securely on port ${PORT}`));
