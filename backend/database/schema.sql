-- ==============================================================================
-- Project: B2 – CRM and Service Management Dashboard
-- Database Schema Definition (PostgreSQL)
-- Phase 2: Relational Database Architecture (Reviewed & Corrected)
-- ==============================================================================

-- Safe execution: Tables and functions are created without dropping existing data.
-- No DROP TABLE or DROP FUNCTION statements are used to protect application data.

-- ==============================================================================
-- 1. Trigger Function: Automatic updated_at timestamp management
-- ==============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION update_updated_at_column() IS 'Automatically refreshes the updated_at column before row update';

-- ==============================================================================
-- 2. Table: customers
-- Purpose: Stores CRM client accounts and primary contact information
-- ==============================================================================
CREATE TABLE IF NOT EXISTS customers (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NULL, -- Optional contact email (uniqueness enforced via partial index)
    phone VARCHAR(50) NOT NULL,
    organisation VARCHAR(255) NOT NULL,
    address TEXT NULL, -- Optional physical or mailing premises address
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Data integrity constraints
    CONSTRAINT chk_customers_name_not_empty 
        CHECK (LENGTH(TRIM(name)) > 0),
    -- Validate email format only when an email address is provided
    CONSTRAINT chk_customers_email_format 
        CHECK (email IS NULL OR email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$')
);

COMMENT ON TABLE customers IS 'Stores client accounts, organisations, and primary contact information';
COMMENT ON COLUMN customers.id IS 'Unique surrogate identifier for each customer';
COMMENT ON COLUMN customers.name IS 'Full legal name or contact person name';
COMMENT ON COLUMN customers.email IS 'Optional contact email address for notifications and CRM tracking';
COMMENT ON COLUMN customers.phone IS 'Primary contact telephone number';
COMMENT ON COLUMN customers.organisation IS 'Company or organizational entity associated with the customer';
COMMENT ON COLUMN customers.address IS 'Physical premises or corporate billing address (optional)';
COMMENT ON COLUMN customers.created_at IS 'Timestamp when the customer record was registered';
COMMENT ON COLUMN customers.updated_at IS 'Timestamp when the customer record was last updated';

-- Trigger for customers updated_at
DROP TRIGGER IF EXISTS trg_customers_updated_at ON customers;
CREATE TRIGGER trg_customers_updated_at
BEFORE UPDATE ON customers
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ==============================================================================
-- 3. Table: technicians
-- Purpose: Stores internal technical staff and service agents
-- ==============================================================================
CREATE TABLE IF NOT EXISTS technicians (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Data integrity constraints
    CONSTRAINT chk_technicians_name_not_empty 
        CHECK (LENGTH(TRIM(name)) > 0),
    CONSTRAINT chk_technicians_email_format 
        CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$')
);

COMMENT ON TABLE technicians IS 'Directory of certified technicians and field service representatives';
COMMENT ON COLUMN technicians.id IS 'Unique surrogate identifier for each technician';
COMMENT ON COLUMN technicians.name IS 'Full name of the technician';
COMMENT ON COLUMN technicians.email IS 'Unique corporate email address for dispatch notices and authentication';
COMMENT ON COLUMN technicians.phone IS 'Direct contact number for technician dispatch';
COMMENT ON COLUMN technicians.created_at IS 'Timestamp when the technician profile was created';

-- ==============================================================================
-- 4. Table: service_requests
-- Purpose: Core ticket records capturing client issues, priority, and lifecycle state
-- Relationship: Many-to-One with customers (Each customer can have multiple service requests)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS service_requests (
    id BIGSERIAL PRIMARY KEY,
    customer_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    priority VARCHAR(50) NOT NULL DEFAULT 'Medium',
    impact VARCHAR(20) NOT NULL DEFAULT 'Medium',
    urgency VARCHAR(20) NOT NULL DEFAULT 'Medium',
    due_date TIMESTAMPTZ NULL, -- Optional target completion or SLA deadline
    technician_id BIGINT NULL, -- Optional assigned field technician or service agent
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Key Constraint
    -- ON DELETE RESTRICT: Preserves customer records and service tickets.
    -- A customer cannot be deleted while associated service requests exist.
    -- Any deletion attempt will be rejected by the database and reported to the user.
    CONSTRAINT fk_service_requests_customer
        FOREIGN KEY (customer_id)
        REFERENCES customers(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    -- Foreign Key Constraint for Technician Assignment
    -- ON DELETE SET NULL: If a technician is removed, requests remain in the system as Unassigned.
    CONSTRAINT fk_service_requests_technician
        FOREIGN KEY (technician_id)
        REFERENCES technicians(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    -- Allowed Status Values
    CONSTRAINT chk_service_requests_status
        CHECK (status IN ('Pending', 'In Progress', 'Completed')),

    -- Allowed Priority Values
    CONSTRAINT chk_service_requests_priority
        CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),

    -- Allowed Impact Values
    CONSTRAINT chk_service_requests_impact
        CHECK (impact IN ('Low', 'Medium', 'High')),

    -- Allowed Urgency Values
    CONSTRAINT chk_service_requests_urgency
        CHECK (urgency IN ('Low', 'Medium', 'High')),

    -- Data integrity: Ensure non-empty titles
    CONSTRAINT chk_service_requests_title_not_empty
        CHECK (LENGTH(TRIM(title)) > 0)
);

COMMENT ON TABLE service_requests IS 'Service tickets and issue tracking logged on behalf of customers';
COMMENT ON COLUMN service_requests.id IS 'Unique surrogate identifier for the service request ticket';
COMMENT ON COLUMN service_requests.customer_id IS 'Foreign key referencing the customer requesting service';
COMMENT ON COLUMN service_requests.title IS 'Concise summary of the service issue';
COMMENT ON COLUMN service_requests.description IS 'Detailed issue description, symptoms, and environment notes';
COMMENT ON COLUMN service_requests.status IS 'Current ticket lifecycle stage: Pending, In Progress, Completed';
COMMENT ON COLUMN service_requests.priority IS 'Urgency classification: Low, Medium, High, Critical';
COMMENT ON COLUMN service_requests.impact IS 'Business impact severity: Low, Medium, High';
COMMENT ON COLUMN service_requests.urgency IS 'Operational urgency timeframe: Low, Medium, High';
COMMENT ON COLUMN service_requests.due_date IS 'Optional target completion or SLA deadline';
COMMENT ON COLUMN service_requests.technician_id IS 'Optional foreign key referencing assigned technician';
COMMENT ON COLUMN service_requests.created_at IS 'Timestamp when the ticket was submitted';
COMMENT ON COLUMN service_requests.updated_at IS 'Timestamp when the ticket attributes were last modified';

-- Trigger for service_requests updated_at
DROP TRIGGER IF EXISTS trg_service_requests_updated_at ON service_requests;
CREATE TRIGGER trg_service_requests_updated_at
BEFORE UPDATE ON service_requests
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ==============================================================================
-- 5. Table: service_history
-- Purpose: Audit log tracking status transitions and activity notes over time
-- Relationship: Many-to-One with service_requests (Each request has multiple history entries)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS service_history (
    id BIGSERIAL PRIMARY KEY,
    service_request_id BIGINT NOT NULL,
    previous_status VARCHAR(50) NULL, -- NULL indicates initial ticket creation event
    new_status VARCHAR(50) NOT NULL,
    activity_note TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign Key Constraint
    -- ON DELETE CASCADE: When a service ticket is deleted, its associated history logs
    -- are concurrently deleted. History is tied directly to the lifecycle of its request.
    CONSTRAINT fk_service_history_request
        FOREIGN KEY (service_request_id)
        REFERENCES service_requests(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Validate previous_status transition values
    CONSTRAINT chk_service_history_previous_status
        CHECK (previous_status IS NULL OR previous_status IN ('Pending', 'In Progress', 'Completed')),

    -- Validate new_status transition values
    CONSTRAINT chk_service_history_new_status
        CHECK (new_status IN ('Pending', 'In Progress', 'Completed')),

    -- Ensure activity note contains meaningful text
    CONSTRAINT chk_service_history_note_not_empty
        CHECK (LENGTH(TRIM(activity_note)) > 0)
);

COMMENT ON TABLE service_history IS 'Audit trail tracking status transitions and operational notes; deleted if the parent request is removed';
COMMENT ON COLUMN service_history.id IS 'Unique surrogate identifier for the audit event';
COMMENT ON COLUMN service_history.service_request_id IS 'Foreign key referencing the associated service request';
COMMENT ON COLUMN service_history.previous_status IS 'Ticket status prior to this update (NULL for initial ticket creation)';
COMMENT ON COLUMN service_history.new_status IS 'New ticket status after this state change';
COMMENT ON COLUMN service_history.activity_note IS 'Technician comment, resolution notes, or dispatch reason';
COMMENT ON COLUMN service_history.changed_at IS 'Exact timestamp when this status or activity modification occurred';

-- ==============================================================================
-- 6. Performance Indexes & Partial Constraints
-- Purpose: Optimize common search, filter, join, and sorting operations
-- ==============================================================================

-- Customers Indexes
CREATE INDEX IF NOT EXISTS idx_customers_name
    ON customers(name);

CREATE INDEX IF NOT EXISTS idx_customers_organisation
    ON customers(organisation);

-- Partial Unique Index on customers.email:
-- Enforces uniqueness for non-NULL email addresses while allowing multiple customers with NULL emails
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_email
ON customers (LOWER(email))
WHERE email IS NOT NULL;

-- Service Requests Indexes
-- Accelerates customer profile queries retrieving all associated requests
CREATE INDEX IF NOT EXISTS idx_service_requests_customer_id
    ON service_requests(customer_id);

-- Optimizes dashboard filtering and Kanban groupings
CREATE INDEX IF NOT EXISTS idx_service_requests_status
    ON service_requests(status);

CREATE INDEX IF NOT EXISTS idx_service_requests_priority
    ON service_requests(priority);

CREATE INDEX IF NOT EXISTS idx_service_requests_impact
    ON service_requests(impact);

CREATE INDEX IF NOT EXISTS idx_service_requests_urgency
    ON service_requests(urgency);

-- Accelerates SLA queries and sorting by upcoming/overdue deadlines (includes NULL due dates)
CREATE INDEX IF NOT EXISTS idx_service_requests_due_date
    ON service_requests(due_date);

-- Composite index supporting frequent dashboard queries filtering customer tickets by status
CREATE INDEX IF NOT EXISTS idx_service_requests_customer_status
    ON service_requests(customer_id, status);

-- Composite index for dashboard queue ordering by status and priority
CREATE INDEX IF NOT EXISTS idx_service_requests_status_priority
    ON service_requests(status, priority);

-- Accelerates technician assignment queries and queues
CREATE INDEX IF NOT EXISTS idx_service_requests_technician_id
    ON service_requests(technician_id);

-- Service History Indexes
-- Accelerates retrieval of the complete activity timeline for any given ticket
CREATE INDEX IF NOT EXISTS idx_service_history_request_id
    ON service_history(service_request_id);

-- Enables fast reverse-chronological sorting of audit timelines
CREATE INDEX IF NOT EXISTS idx_service_history_changed_at
    ON service_history(changed_at DESC);

-- Technicians Indexes
CREATE INDEX IF NOT EXISTS idx_technicians_name
    ON technicians(name);

-- ==============================================================================
-- 7. Seed Data: Default Certified Technicians
-- ==============================================================================
INSERT INTO technicians (name, email, phone) VALUES
    ('Alex Rivera', 'alex.rivera@servicedesk.com', '+1-555-0142'),
    ('Sarah Chen', 'sarah.chen@servicedesk.com', '+1-555-0188'),
    ('Marcus Vance', 'marcus.vance@servicedesk.com', '+1-555-0193')
ON CONFLICT (email) DO NOTHING;
