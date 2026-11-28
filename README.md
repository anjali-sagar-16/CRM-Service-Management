# B2 – CRM and Service Management Dashboard

A full-stack enterprise customer relationship and service request management dashboard built with React, Node.js, Express, and PostgreSQL.

---

## 1. Problem Statement

Service operations teams, support leads, and account managers often struggle with fragmented communication, disparate customer directories, and uncoordinated ticket tracking. Manual spreadsheets or disconnected tools result in missed deadlines, unclear issue ownership, lack of auditability, and poor visibility into overall team throughput.

This project delivers a unified, responsive enterprise CRM and service ticketing dashboard that enables organizations to:
- Maintain an accurate, searchable directory of client accounts.
- Log, categorize, prioritize, and track customer service requests across their lifecycle.
- Enforce relational data integrity (preventing accidental customer deletions when active tickets exist).
- Dynamically detect overdue tickets based on target resolution deadlines.
- Automatically record an immutable chronological audit trail of all status transitions and activity notes.
- Monitor real-time operational KPIs, priority distributions, and resolution rates in a single interface.

---

## 2. Implemented Features

### Operational Dashboard Overview
- **Core KPI Metric Cards:** Real-time counters for Total Registered Customers, Total Service Requests, Pending Triage, In Active Resolution, Closed & Resolved, and Overdue Requests.
- **Operational Hero Banner:** Displays overall resolution rate (`%` resolved), live overdue ticket counts, and dedicated counters for Critical Priority and High Priority tickets.
- **Priority & Urgency Workload Distribution:** Visual breakdown of ticket volume across four priority tiers (Critical, High, Medium, Low) with proportionate progress bars.
- **Lifecycle Pipeline Status:** Visual tracking across three primary stages: Triage & Pending, Active Investigation, and Closed & Verified.
- **Direct Module Navigation:** One-click shortcuts to the Service Request queue and Customer directory.
- **Live Health Status:** Dynamic status indicator connected to `GET /api/health` displaying live backend and PostgreSQL connectivity.
- **Metrics Refresh:** User-triggered metric re-synchronization with automatic timestamp tracking.

### Customer Management (Full CRUD)
- **Customer Directory Table:** Responsive data table displaying Name, Organisation, Email, Phone, Address, and Action controls.
- **4-Metric Summary Bar:** Displays live statistics for Total Client Accounts, Organisations in View, Verified Email Contacts, and Direct Phone Directory.
- **Debounced Search:** 350ms debounced search filtering simultaneously across Name, Email, Phone, and Organisation.
- **Pagination:** Server-side pagination with configurable page limits (10, 25, 50, 100) and page jump navigation.
- **Add / Edit Modal:** Client-side validation for required fields (`name`, `phone`, `organisation`) and optional fields (`email`, `address`) with server error banner mapping.
- **Safe Customer Deletion:** Enforces PostgreSQL foreign-key restrictions (`ON DELETE RESTRICT`). Deletion attempts for customers with associated tickets are rejected with HTTP 400 and an informative error message.

### Service Request Management (Full CRUD & Tracking)
- **Ticket Queue Table:** Comprehensive view showing Request ID, Title, Customer Context (Name & Organisation), Assigned Technician, Status Badge, Priority Badge (with Impact & Urgency tags), Due Date, Overdue Indicator, and Action controls.
- **5-Metric Interactive Summary Bar:** Clickable metric cards (Total, Pending, In Progress, Completed, Overdue) that filter the table queue.
- **Multi-Criteria Filtering:** Simultaneous filtering by Status (`Pending`, `In Progress`, `Completed`), Priority (`Low`, `Medium`, `High`, `Critical`), Impact (`Low`, `Medium`, `High`), Urgency (`Low`, `Medium`, `High`), Assigned Technician (`technician_id` or `unassigned`), Timeline (`Overdue Only`, `On Schedule`), and text search.
- **Create Service Request:** Modal form with dynamic customer selection from live database records, title, description, impact and urgency matrix selectors, technician assignment, and optional target due date. Defaults to `Pending` status.
- **Update Service Request:** Modal allowing updates to title, description, impact, urgency, technician assignment, due date, status, and an optional activity note explaining the change.
- **Atomic Transactional Audit History:** Changing a ticket's status or recalculating priority automatically logs a new entry in `service_history` with the previous status, new status, and activity note within a single PostgreSQL transaction (`BEGIN`/`COMMIT`/`ROLLBACK`).
- **Chronological History Modal:** Step-marked vertical timeline displaying the full history of a service request in chronological order (`GET /api/service-requests/:id/history`), complete with assigned technician and impact $\times$ urgency context.
- **Ticket Deletion:** Removes the service request and cleanly cascades deletion to its associated audit records.

### Technician Assignment & Resource Allocation
- **Technician Directory API:** Dedicated endpoint (`GET /api/technicians`) returning active field technicians.
- **Assignment on Ticket Creation:** Assign tickets to specific technicians upon creation or leave them unassigned.
- **Reassignment & Unassignment:** Dynamically reassign tickets to another technician or return them to unassigned status with immediate UI updates.
- **Referential Integrity (`ON DELETE SET NULL`):** Ensures that if a technician record is removed, tickets remain in the system as unassigned rather than being deleted or causing orphan errors.
- **Technician Queue Filtering:** Dedicated filter in the ticket table toolbar to view tickets assigned to specific technicians or unassigned tickets.

### Advanced Priority Management (ITIL Impact $\times$ Urgency Matrix)
- **Automatic Priority Calculation:** Derives ticket priority automatically from Business Impact (`Low`, `Medium`, `High`) and Operational Urgency (`Low`, `Medium`, `High`):
  - **High Impact + High Urgency** $\rightarrow$ **Critical**
  - **High Impact + Medium Urgency** / **Medium Impact + High Urgency** $\rightarrow$ **High**
  - **High Impact + Low Urgency** / **Medium Impact + Medium Urgency** / **Low Impact + High Urgency** $\rightarrow$ **Medium**
  - **Medium Impact + Low Urgency** / **Low Impact + Medium Urgency** / **Low Impact + Low Urgency** $\rightarrow$ **Low**
- **Conflict Prevention:** Client and server-side logic automatically overrides conflicting manual priority inputs with the calculated matrix value.
- **Backward Compatibility:** Legacy payloads supplying only `priority` automatically infer corresponding `impact` and `urgency` defaults.
- **Audit Logging:** Recalculating priority upon impact/urgency updates automatically records an explanatory entry in `service_history`.

### Dynamic Overdue Tracking
- Overdue status is computed dynamically in PostgreSQL using the rule:
  $$\text{due\_date IS NOT NULL} \land \text{due\_date} < \text{CURRENT\_TIMESTAMP} \land \text{status} \neq \text{'Completed'}$$
- Returned as an `is_overdue` boolean on all ticket queries. Never stored as a stale database column.

---

## 3. Technology Stack

- **Frontend:**
  - **Framework:** React 19 (JavaScript, ES Modules)
  - **Build Tool:** Vite 8
  - **Styling:** Custom CSS design system with design tokens (`index.css`, `layout.css`, `dashboard.css`, `customers.css`, `requests.css`)
  - **Icons:** Lightweight, zero-dependency custom SVGs (`Icons.jsx`)
  - **Linter:** `oxlint`
- **Backend:**
  - **Runtime:** Node.js (v18+; verified on v24)
  - **Framework:** Express.js 4.21 (ES Modules)
  - **Database Client:** `pg` (node-postgres with connection pooling)
  - **Environment Management:** `dotenv`
  - **CORS:** `cors` middleware with configurable client origin
- **Database:**
  - **Engine:** PostgreSQL 16
  - **Containerization:** Docker & Docker Compose (isolated on host port `5433` to prevent conflicts with local port `5432`)

---

## 4. Project Folder Structure

```text
CRM-Service-Management/
├── .env.example                            # Docker environment variables template
├── .gitignore                              # Root Git ignore rules
├── docker-compose.yml                      # PostgreSQL 16 Alpine container definition
├── README.md                               # Project documentation
│
├── backend/                                # Node.js / Express Backend
│   ├── database/
│   │   ├── init-db.js                      # Database connection tester & schema runner
│   │   ├── schema.sql                      # DDL schema, tables, constraints, indexes & triggers
│   │   └── verify-db.js                    # Schema integrity verification script
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js                       # PostgreSQL Pool configuration & query helper
│   │   ├── controllers/
│   │   │   ├── customer.controller.js      # Customer CRUD & customer ticket history
│   │   │   ├── dashboard.controller.js     # Aggregate dashboard metrics (FILTER WHERE)
│   │   │   ├── serviceRequest.controller.js# Ticket CRUD, overdue logic, & history transactions
│   │   │   └── technician.controller.js    # Technician directory controller
│   │   ├── middlewares/
│   │   │   ├── errorHandler.js             # Centralized operational & database error mapping
│   │   │   └── validate.js                 # Request payload validation middleware
│   │   ├── routes/
│   │   │   ├── customer.routes.js          # /api/customers routes
│   │   │   ├── dashboard.routes.js         # /api/dashboard routes
│   │   │   ├── health.routes.js            # /api/health health check route
│   │   │   ├── serviceRequest.routes.js    # /api/service-requests routes
│   │   │   └── technician.routes.js        # /api/technicians routes
│   │   ├── utils/
│   │   │   ├── AppError.js                 # Operational error abstraction
│   │   │   ├── asyncHandler.js             # Express async error wrapper
│   │   │   └── priorityCalculator.js       # Impact x Urgency ITIL priority calculation matrix
│   │   ├── validators/
│   │   │   ├── customer.validator.js       # Customer input rules & sanitizers
│   │   │   └── serviceRequest.validator.js # Ticket input rules, impact/urgency & technician
│   │   ├── app.js                          # Express application & middleware assembly
│   │   └── server.js                       # Server listener on port 5000
│   ├── tests/
│   │   ├── verify-foundation.js            # Foundation error handling & health tests
│   │   ├── verify-customer-api.js          # Customer CRUD, search, pagination, & FK tests
│   │   ├── verify-service-request-api.js   # Service request CRUD, overdue, & history tests
│   │   ├── verify-dashboard-api.js         # Dashboard aggregation & recalculation tests
│   │   ├── verify-technician-api.js        # Technician directory & assignment tests
│   │   └── verify-priority-management.js   # 9-combination matrix, override & filter tests
│   ├── .env.example                        # Backend environment template
│   ├── .gitignore                          # Backend Git ignore rules
│   └── package.json                        # Backend dependencies & npm scripts
│
└── frontend/                               # React / Vite Frontend
    ├── public/
    │   ├── favicon.svg                     # Browser favicon
    │   └── icons.svg                       # Public SVG symbols
    ├── src/
    │   ├── components/
    │   │   ├── common/
    │   │   │   └── Icons.jsx               # Custom SVG icon library
    │   │   ├── customers/
    │   │   │   ├── CustomerList.jsx        # Customer directory table, summary bar, & search
    │   │   │   ├── CustomerModal.jsx       # Customer create & update modal dialog
    │   │   │   └── DeleteConfirmModal.jsx  # Customer deletion confirmation & FK guard
    │   │   ├── dashboard/
    │   │   │   ├── DashboardView.jsx       # Main dashboard layout, hero banner, & pipelines
    │   │   │   └── StatCard.jsx            # KPI metric card component
    │   │   ├── layout/
    │   │   │   ├── Header.jsx              # Top navigation bar with live status badge
    │   │   │   └── Sidebar.jsx             # Deep navy navigation sidebar with health indicator
    │   │   └── requests/
    │   │       ├── DeleteRequestConfirmModal.jsx # Ticket deletion confirmation dialog
    │   │       ├── ServiceHistoryModal.jsx # Chronological audit timeline modal
    │   │       ├── ServiceRequestList.jsx  # Ticket queue table, filters, & search
    │   │       └── ServiceRequestModal.jsx # Ticket create & update modal dialog
    │   ├── services/
    │   │   └── api.js                      # Centralized API service with configurable base URL
    │   ├── styles/
    │   │   ├── customers.css               # Customer management styles
    │   │   ├── dashboard.css               # Dashboard and analytics styles
    │   │   ├── layout.css                  # Sidebar, header, and shell layout styles
    │   │   └── requests.css                # Service request and history modal styles
    │   ├── utils/
    │   │   └── priorityCalculator.js       # Client-side live priority derivation matrix
    │   ├── App.jsx                         # Main application component & navigation routing
    │   ├── index.css                       # Design tokens, color palette, & typography
    │   └── main.jsx                        # React entry point
    ├── .env.example                        # Frontend environment template
    ├── .gitignore                          # Frontend Git ignore rules
    ├── index.html                          # HTML template
    ├── package.json                        # Frontend dependencies & npm scripts
    └── vite.config.js                      # Vite configuration (port 5173 + /api proxy)
```

---

## 5. Database Schema & Relationships

The database utilizes PostgreSQL 16 with relational integrity constraints:

```mermaid
erDiagram
    CUSTOMERS ||--o{ SERVICE_REQUESTS : "places (ON DELETE RESTRICT)"
    TECHNICIANS ||--o{ SERVICE_REQUESTS : "assigned to (ON DELETE SET NULL)"
    SERVICE_REQUESTS ||--o{ SERVICE_HISTORY : "tracks (ON DELETE CASCADE)"

    CUSTOMERS {
        bigserial id PK
        varchar name
        varchar email
        varchar phone
        varchar organisation
        text address
        timestamptz created_at
        timestamptz updated_at
    }

    SERVICE_REQUESTS {
        bigserial id PK
        bigint customer_id FK
        bigint technician_id FK
        varchar title
        text description
        varchar status
        varchar priority
        varchar impact
        varchar urgency
        timestamptz due_date
        timestamptz created_at
        timestamptz updated_at
    }

    SERVICE_HISTORY {
        bigserial id PK
        bigint service_request_id FK
        varchar previous_status
        varchar new_status
        text activity_note
        timestamptz changed_at
    }

    TECHNICIANS {
        bigserial id PK
        varchar name
        varchar email UK
        varchar phone
        timestamptz created_at
    }
```

### Key Constraints & Indexes
1. **Foreign Key Protection (`customers` $\leftarrow$ `service_requests`):** `ON DELETE RESTRICT` ensures a customer record cannot be deleted if associated tickets exist.
2. **Technician Foreign Key (`technicians` $\leftarrow$ `service_requests`):** `ON DELETE SET NULL` ensures tickets remain in the system as unassigned if a technician is removed.
3. **Cascading History (`service_requests` $\leftarrow$ `service_history`):** `ON DELETE CASCADE` ensures that deleting a ticket cleanly removes its audit trail.
4. **Impact & Urgency Check Constraints:** `chk_service_requests_impact` and `chk_service_requests_urgency` restrict values to `Low`, `Medium`, `High`.
5. **Partial Unique Index:** `uq_customers_email` enforces uniqueness on `LOWER(email)` where `email IS NOT NULL`, allowing multiple records with `NULL` email while preventing duplicates for provided emails.
6. **Performance Indexes:** 20 indexes covering foreign keys (`customer_id`, `technician_id`), status, priority, impact, urgency, due date, composite queries (`customer_id, status`, `status, priority`), and history timestamps (`changed_at DESC`).
7. **Triggers:** Automatic `updated_at` refresh on row updates via `update_updated_at_column()`.

---

## 6. Environment Variable Configuration

All sensitive configuration files are excluded from Git via `.gitignore`. Template files with safe placeholders are provided:

### Root `.env` (Docker Compose)
Copy `.env.example` to `.env`:
```env
DB_PORT=5433
DB_NAME=crm_service_db
DB_USER=crm_user
DB_PASSWORD=your_secure_password_here
```

### Backend `.env` (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
# Server Configuration
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5433
DB_NAME=crm_service_db
DB_USER=crm_user
DB_PASSWORD=your_secure_password_here

# Optional: Full Database Connection String (takes precedence if provided)
# DATABASE_URL=postgresql://crm_user:your_secure_password_here@localhost:5433/crm_service_db
```

### Frontend `.env` (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
# Optional: In local development, leave empty to use the Vite local proxy (/api -> http://localhost:5000)
# In production, specify ONLY the backend origin (without /api and without a trailing slash):
# VITE_API_BASE_URL=https://your-crm-backend.onrender.com
VITE_API_BASE_URL=
```

---

## 7. Setup & Getting Started

### Prerequisites
- **Node.js** (v18+; tested on v24)
- **npm** (v9+; tested on v11)
- **Docker** and **Docker Compose**

---

### Step 1: Start the PostgreSQL Database Container
From the project root:
```bash
# Start the CRM database container in the background
docker compose up -d

# Verify container health (should show healthy on port 5433)
docker compose ps
```

---

### Step 2: Backend Setup & Schema Initialization
Navigate to the `backend` directory:
```bash
cd backend

# Install dependencies
npm install

# Initialize database tables, indexes, and triggers
npm run db:init

# Start backend in development mode (with nodemon)
npm run dev

# Or start in standard production mode
npm start
```
The backend server will start on `http://localhost:5000`.

---

### Step 3: Frontend Setup
Open a new terminal and navigate to the `frontend` directory:
```bash
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```
The frontend will be available at `http://localhost:5173`.

---

## 8. Available API Endpoints

All endpoints return JSON with consistent `{ status: "success" | "fail" | "error", data: ... }` structures:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Live system and PostgreSQL connection health status |
| `GET` | `/api/technicians` | Retrieve all registered technicians for assignment |
| `GET` | `/api/dashboard/stats` | Aggregated dashboard KPI metrics, priority counts, overdue totals, and high/critical priorities |
| `GET` | `/api/customers` | List customers with search (`?search=`), pagination (`?page=`, `?limit=`) |
| `GET` | `/api/customers/:id` | Retrieve single customer details |
| `POST` | `/api/customers` | Register a new customer record |
| `PUT` | `/api/customers/:id` | Update customer contact profile |
| `DELETE` | `/api/customers/:id` | Delete customer (rejected with HTTP 400 if active tickets exist) |
| `GET` | `/api/customers/:id/service-requests` | Retrieve all tickets for a specific customer with optional `?status=` filter |
| `GET` | `/api/service-requests` | List tickets with filters (`?status=`, `?priority=`, `?impact=`, `?urgency=`, `?technician_id=`, `?overdue=true\|false`), search, and pagination |
| `GET` | `/api/service-requests/:id` | Retrieve single ticket details with joined customer and technician information |
| `GET` | `/api/service-requests/:id/history` | Retrieve chronological status audit timeline |
| `POST` | `/api/service-requests` | Create ticket with impact/urgency priority calculation & technician assignment in an atomic transaction |
| `PUT` | `/api/service-requests/:id` | Update ticket details, reassign technician, recompute priority, and log status change to history in an atomic transaction |
| `DELETE` | `/api/service-requests/:id` | Delete ticket and cascade-delete associated history records |

---

## 9. Testing & Quality Verification

### Run Backend Test Suites
From the `backend` directory:
```bash
cd backend

# Run all 6 comprehensive verification test suites (347 tests)
npm test

# Or run targeted individual test suites:
npm run test:customers   # Customer CRUD, search, pagination & FK tests (101 tests)
npm run test:requests    # Ticket CRUD, overdue logic & history tests (104 tests)
npm run test:dashboard   # Metric aggregations & recalculation tests (37 tests)
npm run test:technicians # Technician directory & assignment tests (29 tests)
npm run test:priority    # Priority matrix, calculation, overrides & filter tests (52 tests)
```

### Run Frontend Linter & Production Build
From the `frontend` directory:
```bash
cd frontend

# Run Oxlint (104 rules checked)
npm run lint

# Build production bundle
npm run build

# Preview production build locally
npm run preview
```

---

## 10. Screenshots

> *Placeholder: Screenshots of the application interface will be added here.*

| Dashboard Overview | Customer Management |
| :---: | :---: |
| *(Screenshot: Dashboard Overview with KPI cards, resolution rate, and priority tracks)* | *(Screenshot: Customer Directory table with search bar and Add Customer modal)* |

| Service Requests Queue | Chronological Audit History |
| :---: | :---: |
| *(Screenshot: Ticket Queue with multi-criteria filters and status badges)* | *(Screenshot: Step-marked vertical audit timeline modal)* |
