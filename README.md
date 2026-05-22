# SimPay Backend API

A **Node.js / Express.js** REST API for the SimPay web-based digital payment system, built according to the Software Requirements Specification (SRS v1.1).

## Tech Stack

| Layer       | Technology          |
|-------------|---------------------|
| Runtime     | Node.js v18+        |
| Framework   | Express.js          |
| Database    | SQLite (via sql.js) |
| Auth        | JWT + bcrypt        |
| Validation  | express-validator   |
| Security    | helmet, cors        |

> **MySQL note:** The SRS lists MySQL as an option. To switch, replace `config/database.js` with a `mysql2` + connection pool implementation — all controllers use the same `query / run / get` interface, so no controller changes are needed.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set a strong JWT_SECRET

# 3. Start the server
node index.js
# → http://localhost:3000
```

---

## Project Structure

```
simpay-backend/
├── index.js                  # App entry point
├── .env.example              # Environment template
├── config/
│   └── database.js           # DB init, schema, helpers
├── middleware/
│   └── auth.js               # JWT authentication guard
├── controllers/
│   ├── authController.js     # Register, Login, Logout, Profile
│   ├── balanceController.js  # Balance, Cash In, Send Money
│   ├── itemController.js     # Item listing
│   ├── paymentController.js  # Checkout, Receipts
│   └── transactionController.js # Transaction history
├── routes/
│   ├── auth.js
│   ├── wallet.js
│   ├── items.js
│   ├── payments.js
│   └── transactions.js
└── utils/
    └── auditLogger.js        # REQ-SEC: audit trail
```

---

## API Reference

All protected endpoints require the header:
```
Authorization: Bearer <token>
```

### Auth

| Method | Endpoint              | Auth | Description              | SRS Req     |
|--------|-----------------------|------|--------------------------|-------------|
| POST   | `/api/auth/register`  | ✗    | Create account           | REQ-AUTH-1,2|
| POST   | `/api/auth/login`     | ✗    | Login, receive JWT       | REQ-AUTH-3,4,5|
| POST   | `/api/auth/logout`    | ✓    | End session              | REQ-AUTH-6  |
| GET    | `/api/auth/me`        | ✓    | Get current user profile | -           |

**Register body:**
```json
{
  "username": "johndoe",
  "email": "john@example.com",
  "password": "Password1"
}
```

**Login body:**
```json
{ "email": "john@example.com", "password": "Password1" }
```

**Login response:**
```json
{
  "success": true,
  "data": {
    "token": "eyJ...",
    "user": { "id": "...", "username": "johndoe", "email": "...", "balance": 0 }
  }
}
```

---

### Wallet

| Method | Endpoint                  | Description               | SRS Req         |
|--------|---------------------------|---------------------------|-----------------|
| GET    | `/api/wallet/balance`     | View current balance      | REQ-BAL-1       |
| POST   | `/api/wallet/cash-in`     | Add funds to account      | REQ-CASH-1–4    |
| POST   | `/api/wallet/send-money`  | Transfer to another user  | REQ-SEND-1–5    |

**Cash In body:**
```json
{ "amount": 500 }
```

**Send Money body:**
```json
{ "recipient_username": "janedoe", "amount": 100 }
```

---

### Items

| Method | Endpoint             | Description           | SRS Req        |
|--------|----------------------|-----------------------|----------------|
| GET    | `/api/items`         | List all items        | REQ-ITEM-1,2,5 |
| GET    | `/api/items/categories` | List categories    | -              |
| GET    | `/api/items/:id`     | Get item details      | REQ-ITEM-2     |

**Query params:** `?category=bills`

---

### Payments

| Method | Endpoint                        | Description              | SRS Req             |
|--------|---------------------------------|--------------------------|---------------------|
| POST   | `/api/payments/checkout`        | Process payment          | REQ-PAY-1–5, REQ-BAL-2,3,4 |
| GET    | `/api/payments/receipt/:id`     | View receipt             | REQ-REC-1,2,3       |

**Checkout body:**
```json
{
  "items": [
    { "item_id": "uuid-here", "quantity": 1 },
    { "item_id": "another-uuid", "quantity": 2 }
  ]
}
```

**Checkout response (includes receipt):**
```json
{
  "success": true,
  "message": "Payment successful.",
  "data": {
    "transaction_id": "...",
    "payment_id": "...",
    "receipt": {
      "receipt_number": "REC-ABCD1234",
      "issued_at": "2026-03-26T10:00:00.000Z",
      "customer": { "username": "johndoe", "email": "john@example.com" },
      "items": [
        { "name": "Internet Load", "quantity": 1, "unit_price": "99.00", "subtotal": "99.00" }
      ],
      "summary": { "total_amount": "99.00" },
      "remaining_balance": "401.00",
      "status": "PAID"
    }
  }
}
```

---

### Transactions

| Method | Endpoint                  | Description               | SRS Req        |
|--------|---------------------------|---------------------------|----------------|
| GET    | `/api/transactions`       | Full history (newest first)| REQ-HIST-1–3  |
| GET    | `/api/transactions/:id`   | Single transaction detail  | -              |

**Query params:** `?type=payment&limit=20&offset=0`

Transaction types: `payment`, `cash_in`, `send_money`, `receive_money`

---

### Health Check

```
GET /api/health
```

---

## Database Schema

```sql
users           -- id, username, email, password(hashed), balance
items           -- id, name, description, price, category, is_available
transactions    -- id, user_id, type, amount, description, reference_id, status
payments        -- id, user_id, total_amount, status
payment_items   -- id, payment_id, item_id, quantity, unit_price, subtotal
audit_logs      -- id, user_id, action, ip_address, details
```

---

## Security Features (REQ-SEC)

- Passwords hashed with **bcrypt** (cost factor 12)
- All routes protected by **JWT Bearer tokens**
- **Helmet** sets secure HTTP headers
- **Input validation** on all user-facing fields (express-validator)
- **Audit log** records login attempts, payments, cash-in, and send-money
- Balance checked atomically before every deduction (REQ-BAL-2)
- No external APIs or payment gateways used (SRS §2.5)

---

## Environment Variables

| Variable       | Default            | Description                   |
|----------------|--------------------|-------------------------------|
| `PORT`         | `3000`             | Server port                   |
| `JWT_SECRET`   | *(change this!)*   | JWT signing secret            |
| `JWT_EXPIRES_IN`| `24h`             | Token lifetime                |
| `DB_PATH`      | `./simpay.db`      | SQLite file path              |
| `NODE_ENV`     | `development`      | Environment mode              |
| `CORS_ORIGIN`  | `*`                | Allowed CORS origin           |

---

## Requirements Traceability

| Feature             | SRS Section | Requirements                           |
|---------------------|-------------|----------------------------------------|
| User Authentication | 3.1         | REQ-AUTH-1 through REQ-AUTH-6          |
| Item Selection      | 3.2         | REQ-ITEM-1 through REQ-ITEM-5          |
| Payment Processing  | 3.3         | REQ-PAY-1 through REQ-PAY-5            |
| Receipt Generation  | 3.4         | REQ-REC-1 through REQ-REC-3            |
| Transaction History | 3.5         | REQ-HIST-1 through REQ-HIST-3          |
| Balance Management  | 3.6         | REQ-BAL-1 through REQ-BAL-5            |
| Cash In             | 3.7         | REQ-CASH-1 through REQ-CASH-4          |
| Send Money          | 3.8         | REQ-SEND-1 through REQ-SEND-5          |
| Security            | 5.3         | bcrypt, JWT, HTTPS-ready, audit logs   |
| Performance         | 5.1         | Lightweight SQLite, <5s response goal  |
