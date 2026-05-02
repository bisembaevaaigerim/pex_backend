# PEX Backend — Personal Exchange API

Real-time trading platform where every user acts as a "Public Company." Built with Node.js, Express, MongoDB, and native WebSockets.

## Tech Stack

- **Node.js + Express** — REST API
- **MongoDB + Mongoose** — database
- **ws** — native WebSocket library (no Socket.io)
- **JWT** — authentication via jsonwebtoken
- **bcryptjs** — password hashing

## Project Structure

```
├── server.js              # Entry point: Express + WebSocket server
├── middleware/
│   └── auth.js            # JWT verification middleware
├── models/
│   ├── User.js            # User schema (username, email, password, walletBalance, portfolio)
│   └── Stock.js           # Stock schema (ticker, price, ownerUsername, description, priceHistory)
├── routes/
│   ├── auth.js            # POST /register, POST /login, GET /me
│   ├── stocks.js          # GET /stocks, POST /stocks, PATCH /stocks/:ticker/price
│   └── trades.js          # POST /trades/buy, POST /trades/sell
├── package.json
└── .env                   # Environment variables (not committed)
```

## API Endpoints

### Auth

| Method | Endpoint         | Description                  | Auth |
|--------|------------------|------------------------------|------|
| POST   | /api/auth/register | Create account ($10,000 start) | No   |
| POST   | /api/auth/login    | Login, returns JWT token       | No   |
| GET    | /api/auth/me       | Get current user data          | Yes  |

### Stocks

| Method | Endpoint                    | Description                        | Auth |
|--------|-----------------------------|------------------------------------|------|
| GET    | /api/stocks                 | List all stocks                    | No   |
| POST   | /api/stocks                 | Create your stock (one per user)   | Yes  |
| PATCH  | /api/stocks/:ticker/price   | Update price (owner only, 403 otherwise) | Yes  |

### Trades

| Method | Endpoint         | Description                           | Auth |
|--------|------------------|---------------------------------------|------|
| POST   | /api/trades/buy  | Buy shares (checks wallet balance)    | Yes  |
| POST   | /api/trades/sell | Sell shares (checks share ownership)  | Yes  |

## WebSocket Protocol

The server uses the native `ws` library. JWT authentication is passed through the `Sec-WebSocket-Protocol` header during the initial handshake (browsers don't support custom headers for WebSocket connections).

When a stock owner updates their price via the API, the server broadcasts to all connected clients:

```json
{
  "type": "TICKER_UPDATE",
  "payload": {
    "ticker": "DEV",
    "price": 42.50
  }
}
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create `.env` file

```env
MONGODB_URI=mongodb+srv://your_connection_string
JWT_SECRET=your_secret_key
FRONTEND_URL=http://localhost:3000
PORT=5000
```

### 3. Run

```bash
# Development (with auto-restart)
npm run dev

# Production
npm start
```

## Deployment (Render / Railway)

### Railway

1. Push code to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Add environment variables:
   - `MONGODB_URI` — your MongoDB Atlas connection string
   - `JWT_SECRET` — any secret string
   - `FRONTEND_URL` — your Vercel frontend URL (for CORS)
   - `PORT` — 5000
4. Go to Settings → Networking → Generate Domain
5. Use the generated URL as `VITE_API_URL` in the frontend

### Render

1. Push code to GitHub
2. Go to [render.com](https://render.com) → New Web Service
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Add the same environment variables as above

## Key Architectural Decisions

- **No Socket.io** — uses raw `ws` library as required
- **Sec-WebSocket-Protocol** — JWT is passed as a WebSocket subprotocol since browsers don't allow custom headers on WebSocket connections
- **Net Worth is NOT stored in the database** — only `walletBalance` and `portfolio` (share counts) are stored; the frontend calculates total valuation using live prices
- **Atomic trades** — buy/sell operations verify balance/shares and update in a single logic block
- **Owner-only price updates** — PATCH endpoint returns 403 if the authenticated user is not the stock owner
