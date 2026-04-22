# Zync 💬

Modern real-time chat application built with React, Node.js, Socket.io, and PostgreSQL.

## Stack

- React + Vite (client)
- Node.js + Express + Socket.io (server)
- PostgreSQL (primary data store)
- Redis (optional, used when available)

## Repository structure

```text
client/
  src/
    pages/
      AuthPage.jsx
      ChatPage.jsx
    lib/
      api.js
      socket.js

server/
  src/
    routes/
      auth.js
      users.js
      friends.js
      chats.js
      messages.js
    services/
      emailService.js
      presenceService.js
      messagePayload.js
    socket/
      index.js
  sql/
    001_init.sql
    002_email_otps.sql
    003_pending_signups.sql
    004_pending_signup_resend_cooldown.sql
    005_friend_requests.sql
    006_message_replies.sql
    007_user_blocks.sql
    008_message_edit_delete.sql
```

## High-level architecture flow

1. Client sends HTTP requests to Express API at /api/*.
2. Authenticated users receive JWT on login.
3. Client connects Socket.io using JWT.
4. Server validates JWT and joins user room and chat rooms.
5. Messaging happens via both HTTP (history, edit, delete) and Socket.io (live updates).
6. PostgreSQL stores all durable state.
7. Redis is optional; app continues if Redis is unavailable.

## Detailed project flow

### 1) Registration and email verification flow

1. User submits username, email, password from AuthPage.
2. Server validates request and checks conflicts against:
   - verified users
   - pending_signups
3. Server hashes password and creates a pending signup record.
4. Server generates OTP and stores hashed OTP with expiry.
5. OTP handling in current implementation:
   - OTP is always logged in server terminal for development visibility.
   - Server attempts to send OTP to user email via Nodemailer/SMTP.
   - In non-production, if SMTP fails, fallback keeps flow alive and logs full OTP email content in terminal.
   - In production, SMTP failure throws and request fails (strict behavior).
6. User enters OTP in Verify screen.
7. Server verifies OTP, creates or updates verified user, deletes pending signup, and returns success.

### 2) Resend verification OTP flow

1. User clicks Resend OTP.
2. Server checks pending signup existence.
3. Server enforces resend cooldown.
4. New OTP is generated, hashed, and expiry is reset.
5. OTP is logged in terminal and email send is attempted again.

### 3) Login flow

1. User submits email and password.
2. Server verifies credentials and verified status.
3. Server returns JWT token.
4. Client stores token and uses it for API and socket auth.

### 4) Forgot password flow

1. User requests OTP with email.
2. If account exists, server stores hashed OTP for forgot_password purpose.
3. OTP is logged in terminal and email send is attempted.
4. User submits email + OTP + new password.
5. Server verifies OTP and updates password hash.

### 5) Social graph flow (friends and blocking)

1. User searches users.
2. User sends friend request.
3. Receiver accepts request; friendship pair is created.
4. Either user can block the other:
   - existing friendship is removed
   - pending friend requests are removed
   - direct chat actions are blocked when either side is blocked

### 6) Direct chat flow

1. User opens friend chat.
2. Server ensures friendship and no block state.
3. Server creates direct chat lazily if missing.
4. Client fetches latest messages with pagination support.
5. Sending a message emits socket event and updates chat room in real time.
6. Message operations:
   - reply
   - edit (own message only)
   - delete for me
   - delete for everyone (own message only)

### 7) Group chat flow

1. User creates group (creator is admin).
2. Admin adds members from friend list.
3. Members can exchange real-time group messages.
4. Admin actions:
   - add member
   - remove member
   - promote member to admin
   - delete group

### 8) Presence and realtime flow

1. On socket connect, server authenticates JWT.
2. Server joins rooms:
   - user:<id>
   - chat:<chatId> for all member chats
3. Server emits presence updates (online/offline + lastSeenAt).
4. Typing status is broadcast to active chat room.

## Key APIs

### Auth

- POST /api/auth/register
- POST /api/auth/verify-email
- POST /api/auth/resend-verification-otp
- POST /api/auth/login
- POST /api/auth/forgot-password/request-otp
- POST /api/auth/forgot-password/reset

### Users

- GET /api/users/me
- GET /api/users/search?q=<query>
- GET /api/users/:userId/status

### Friends

- POST /api/friends/request
- GET /api/friends/requests
- GET /api/friends/requests/sent
- POST /api/friends/requests/:requestId/accept
- GET /api/friends/list
- POST /api/friends/block/:userId
- DELETE /api/friends/block/:userId
- GET /api/friends/block-status/:userId

### Chats and messages

- GET /api/chats/direct/:otherUserId/messages
- GET /api/chats/groups
- POST /api/chats/groups
- GET /api/chats/groups/:groupId/messages
- GET /api/chats/groups/:groupId/members
- POST /api/chats/groups/:groupId/members
- DELETE /api/chats/groups/:groupId/members/:memberId
- POST /api/chats/groups/:groupId/admins/:memberId
- DELETE /api/chats/groups/:groupId
- PATCH /api/messages/:messageId
- DELETE /api/messages/:messageId?scope=me|everyone

## Environment setup

Create server/.env from server/.env.example.

Required minimum:

- DATABASE_URL
- JWT_SECRET

For OTP email delivery:

- SMTP_HOST
- SMTP_PORT
- SMTP_SECURE
- SMTP_USER
- SMTP_PASS
- EMAIL_FROM

Recommended Gmail SMTP values:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_real_gmail@gmail.com
SMTP_PASS=your_16_character_app_password
EMAIL_FROM=Zync <your_real_gmail@gmail.com>
```

Important: for Gmail, use App Password (requires 2-Step Verification), not your normal account password.

## Run locally (Windows PowerShell)

### 1) Server

```powershell
cd server
npm install
Copy-Item .env.example .env
# edit .env values
npm run db:migrate
npm run dev
```

### 2) Client (new terminal)

```powershell
cd client
npm install
npm run dev
```

### 3) Open app

- Client: http://localhost:5173
- Server: http://localhost:4000
- Health check: http://localhost:4000/health

## OTP behavior in development (current)

- OTP is printed in server terminal for both:
  - email verification
  - forgot password
- OTP email is still attempted to the user email.
- If SMTP is broken in non-production, fallback logs the email body and avoids blocking local development.

Terminal examples:

```text
[OTP EMAIL_VERIFICATION] To: user@gmail.com | OTP: 123456
[OTP FORGOT_PASSWORD] To: user@gmail.com | OTP: 654321
```

## Troubleshooting

### OTP not received in mailbox

1. Confirm server/.env has real SMTP_USER and SMTP_PASS values.
2. If using Gmail, confirm App Password is used.
3. Restart server after changing .env.
4. Check spam/promotions folders.
5. Check server logs for OTP and SMTP error fallback messages.

### Client cannot call backend

1. Ensure server is running on port 4000.
2. Ensure CLIENT_ORIGIN in .env matches client URL.
3. Check browser console/network for 4xx/5xx errors.

### Database issues

1. Ensure PostgreSQL is running.
2. Verify DATABASE_URL.
3. Run npm run db:migrate again.

## Notes for contributors

- Run database migrations whenever new SQL files are added to server/sql.
- Keep auth flow compatible with pending signup + OTP verification design.
- Avoid logging sensitive data in production environments.
