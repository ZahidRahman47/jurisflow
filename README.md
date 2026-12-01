# JurisFlow API

Multi-tenant practice management API for law firms: team accounts, clients, matters (cases), tasks, time tracking and invoicing.

Built with Node.js (ES modules), Express 5, MongoDB/Mongoose and Zod.

## Getting started

**Requirements:** Node.js 22+ and a MongoDB **replica set** (MongoDB Atlas works out of the box). A replica set is required because registration and invoicing use transactions; a standalone `mongod` will fail on those requests.

```bash
npm install
cp .env.example .env    # then fill in MONGODB_URI and JWT_ACCESS_SECRET
npm run dev             # http://localhost:5000
```

Every variable is documented in [.env.example](.env.example). Configuration is validated at startup, and the server refuses to boot with a clear list of problems if something is missing or malformed.

In development, if `SMTP_HOST` is empty, emails (verification, password reset, invitations) are printed to the console instead of being sent, so you can copy the links from there.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start with auto-reload (nodemon) |
| `npm start` | Start for production |
| `npm test` | Run the integration test suite |
| `npm run db:indexes` | Create all database indexes. **Run this on every production deploy**, where automatic index creation is disabled. Outside production, indexes are built on startup. |

## Project structure

```
server.js                  Boot, graceful shutdown
src/
  app.js                   Express app: security middleware, routes, error handling
  config/                  Validated env, database connection
  modules/<feature>/       One folder per feature:
    *.model.js               Mongoose schema
    *.validators.js          Zod schemas for body / query / params
    *.service.js             Business rules (all database access lives here)
    *.controller.js          Thin HTTP layer
    *.routes.js              Routes + auth/role/validation middleware
  shared/                  Middlewares, utils, email service, counters
scripts/                   Operational scripts (index builds)
tests/                     Integration tests (node:test + supertest + in-memory MongoDB)
```

## Conventions

- **Responses:** success is `{ "success": true, "data": { ... } }`. Errors are `{ "success": false, "message": "...", "errors": [{ "field", "message" }] }`, and `errors` is only present for validation failures.
- **Auth:** send `Authorization: Bearer <accessToken>`. Access tokens last 15 minutes. The refresh token lives in an httpOnly cookie scoped to `/api/auth`; call `POST /api/auth/refresh` (with credentials) to get a new access token.
- **Tenancy:** every record belongs to a firm. Users only ever see their own firm's data, and another firm's ids return `404`.
- **Money is in integer cents.** `hourlyRate: 30000` means 300.00 per hour. Each firm has a `currency` (default `USD`), and an invoice keeps a copy of the currency it was created with.
- **Dates** accept ISO 8601 strings (`"2026-11-02"` or a full timestamp).
- **Lists** accept `page` (default 1) and `limit` (default 20, max 100) and return `pagination: { page, limit, total, totalPages }`.
- **Updates** are partial (`PATCH`). Send `null` to clear an optional field.
- Records are closed or archived rather than deleted. Only tasks, unbilled time entries and draft invoices can be deleted.

## Roles

| | owner | admin | lawyer | staff |
| --- | :-: | :-: | :-: | :-: |
| Manage firm settings, invite/manage users | ✓ | ✓ | | |
| Create / edit clients | ✓ | ✓ | ✓ | ✓ |
| Archive clients | ✓ | ✓ | ✓ | |
| Create / edit / close matters | ✓ | ✓ | ✓ | |
| Create / edit tasks | ✓ | ✓ | ✓ | ✓ |
| Delete tasks | ✓ | ✓ | own | own |
| Log time | ✓ | ✓ | own | own |
| Log / edit time for others | ✓ | ✓ | | |
| Set a custom rate on a time entry | ✓ | ✓ | ✓ | |
| Create / edit / send / void invoices | ✓ | ✓ | ✓ | |
| View everything in the firm | ✓ | ✓ | ✓ | ✓ |

Owners can manage admins, lawyers and staff. Admins can manage lawyers and staff. Nobody can manage their own account.

## API reference

All routes are prefixed with `/api`. Every route except health and the public auth routes requires a bearer token.

### Health
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | `200` when the database is connected, `503` otherwise |

### Auth: `/auth`
| Method | Path | Notes |
| --- | --- | --- |
| POST | `/register` | Creates a firm and its owner, and returns a session |
| POST | `/login` | |
| POST | `/refresh` | Rotates the refresh cookie. Reusing an old refresh token revokes that session family |
| POST | `/logout` | |
| POST | `/logout-all` | Revokes every session for the user |
| GET | `/me` | Current user with their firm |
| POST | `/verify-email`, `/resend-verification` | |
| POST | `/forgot-password`, `/reset-password` | |
| PATCH | `/change-password` | Signs out other sessions |
| POST | `/accept-invite` | Sets a password and activates an invited user |

### Users: `/users`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `role`, `status`, `search` |
| PATCH | `/me` | Update your own name |
| POST | `/invite` | Requires a verified email address |
| GET | `/:id` | |
| POST | `/:id/resend-invite` | |
| DELETE | `/:id/invite` | Revoke a pending invitation |
| PATCH | `/:id/role`, `/:id/status` | Disabling a user signs them out everywhere |

### Firm: `/firm`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Firm details and member counts |
| PATCH | `/` | `name`, `email`, `phone`, `currency` |

### Clients: `/clients`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `status` (default `active`), `type`, `search` |
| POST | `/` | `type` (`individual` or `organization`), `name`, optional `email`, `phone`, `address`, `notes` |
| GET / PATCH | `/:id` | Archived clients can't be edited |
| PATCH | `/:id/status` | `active` or `archived`. A client can't be archived while it still has open matters |

### Matters: `/matters`
A matter is a case or engagement for a client. Each one gets a per-firm number such as `M-2026-0001`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `status`, `clientId`, `leadLawyerId`, `billingType`, `mine=true` (I'm lead or on the team), `search` (title, number, practice area) |
| POST | `/` | `clientId`, `title`, optional `description`, `practiceArea`, `billingType` (`hourly`, `flat_fee`, `contingency`, `pro_bono`), `hourlyRate`, `leadLawyerId` (defaults to you), `teamMemberIds`, `openedAt` |
| GET | `/:id` | Includes the client, lead lawyer and team members |
| PATCH | `/:id` | Closed matters are read-only |
| PATCH | `/:id/status` | `open`, `on_hold` or `closed`. Closing locks the matter: no new edits, tasks or time |

Clients must be active to open a matter. The lead lawyer must be an active owner, admin or lawyer, and team members must be active firm members.

### Tasks: `/tasks`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `status`, `priority`, `matterId`, `assigneeId`, `mine=true` (assigned to me), `overdue=true`, `dueFrom`, `dueTo`, `search`. `sort`: `-createdAt` (default), `createdAt`, `dueDate`, `-dueDate` |
| POST | `/` | `title`, optional `description`, `matterId`, `assigneeId`, `dueDate`, `priority` (`low`, `medium`, `high`, `urgent`) |
| GET / PATCH / DELETE | `/:id` | Only the creator, an owner or an admin can delete |
| PATCH | `/:id/status` | `todo`, `in_progress` or `done`. `completedAt` is set automatically |

A task is overdue when its due date has passed and it isn't `done`.

### Time entries: `/time-entries`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `matterId`, `userId`, `mine=true`, `billable`, `billed`, `invoiceId`, `from`, `to`. Also returns a `summary` for the whole filter: `totalMinutes`, `billableMinutes`, `billableAmount`, `unbilledAmount` |
| POST | `/` | `matterId`, `date`, `durationMinutes` (1–1440), `description`, optional `billable`, `rate`, `userId` (owner/admin only) |
| GET / PATCH / DELETE | `/:id` | Only the person who did the work, an owner or an admin. **Entries on an invoice are locked** |

- `rate` defaults to the matter's `hourlyRate` and is stored on the entry, so changing the matter's rate later doesn't change past entries.
- `amount` is always calculated: `round(rate × minutes / 60)`.
- `billable` defaults to `true` on hourly matters and `false` on other billing types.

### Invoices: `/invoices`
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Filters: `status`, `clientId`, `matterId`, `overdue=true`, `search` (invoice number). Line items are left out of list responses |
| POST | `/` | Creates a **draft** (see below) |
| GET | `/:id` | Full invoice with line items |
| PATCH | `/:id` | Drafts only: `fixedItems` (replaces all fixed lines), `taxRate`, `issueDate`, `dueDate`, `notes` |
| PATCH | `/:id/status` | `sent`, `paid` or `void` |
| DELETE | `/:id` | Drafts only. Frees the draft's time entries |

**Creating an invoice** (`POST /invoices`):

```json
{
  "matterId": "…",
  "timeFrom": "2026-11-01",
  "timeTo": "2026-11-30",
  "fixedItems": [{ "description": "Court filing fee", "quantity": 1, "unitPrice": 35000 }],
  "taxRate": 7.5,
  "notes": "Thank you for your business"
}
```

- With no `timeEntryIds`, the invoice includes **every unbilled, billable entry on the matter**, optionally limited to the `timeFrom`/`timeTo` range.
- `timeEntryIds` picks exact entries instead. Use `"timeEntryIds": []` for an invoice with fixed items only.
- An invoice must end up with at least one line item.

**Lifecycle:**

```
draft ──send──▶ sent ──▶ paid
  │               └────▶ void   (time entries are freed and can be billed again)
  └── delete             (time entries are freed)
```

- The invoice number (`INV-2026-0001`) is assigned when the invoice is **sent**, so deleted drafts never leave gaps in the numbering.
- Sending sets `issueDate` to today unless one was set, and `dueDate` to 30 days after it unless one was set.
- `subtotal`, `taxAmount` and `total` are always calculated by the server. `taxRate` is a percentage with up to 2 decimals.
- Taking time entries onto an invoice, and status changes, run in transactions, so a time entry can never be billed twice.

## Testing

```bash
npm test
```

The tests start the real app against a throwaway in-memory MongoDB replica set (`mongodb-memory-server`), so they don't need a database or touch yours. The first run downloads a MongoDB binary of about 75 MB. Rate limiting and console emails are switched off when `NODE_ENV=test`.

The suite covers matters, tasks, time entries and invoices. That includes tenant isolation, role checks, money math, locking of billed time and the invoice lifecycle.
