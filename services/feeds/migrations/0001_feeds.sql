CREATE TABLE IF NOT EXISTS feeds (
    id TEXT PRIMARY KEY CHECK (id IN ('usgs', 'ecb')),
    snapshot TEXT,
    next_at INTEGER NOT NULL DEFAULT 0,
    lease_owner TEXT,
    lease_until INTEGER NOT NULL DEFAULT 0
);
