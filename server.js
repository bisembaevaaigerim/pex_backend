require('dotenv').config();
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const mongoose = require('mongoose');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const { createPriceRoute } = require('./routes/stocks');
const tradesRoutes = require('./routes/trades');
const { verifyWsToken } = require('./middleware/auth');

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:3000',
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

app.use(express.json());

const wss = new WebSocket.Server({
  server,
  handleProtocols: (protocols) => {
    const token = [...protocols][0];
    return token || false;
  },
});

const clients = new Map();

wss.on('connection', async (ws, req) => {
  const protocolHeader = req.headers['sec-websocket-protocol'];
  const token = protocolHeader ? protocolHeader.split(',')[0].trim() : null;

  if (!token) {
    ws.close(4001, 'No token provided');
    return;
  }

  const user = await verifyWsToken(token);
  if (!user) {
    ws.close(4003, 'Invalid token');
    return;
  }

  clients.set(ws, { userId: user._id.toString(), username: user.username });
  console.log(`[WS] Connected: ${user.username} (${clients.size} total)`);

  ws.send(JSON.stringify({
    type: 'CONNECTED',
    payload: { message: `Welcome, ${user.username}!` },
  }));

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[WS] Disconnected: ${user.username} (${clients.size} total)`);
  });

  ws.on('error', (err) => {
    console.error(`[WS] Error for ${user.username}:`, err.message);
    clients.delete(ws);
  });
});

const broadcast = (data) => {
  const message = JSON.stringify(data);
  let sent = 0;
  clients.forEach((_, ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
      sent++;
    }
  });
  console.log(`[WS] Broadcast to ${sent} clients:`, data);
};

app.use('/api/auth', authRoutes);
app.use('/api/stocks', createPriceRoute(broadcast));
app.use('/api/trades', tradesRoutes);

app.get('/health', (_, res) => res.json({ status: 'ok', clients: clients.size }));

app.use((_, res) => res.status(404).json({ message: 'Route not found' }));

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });
