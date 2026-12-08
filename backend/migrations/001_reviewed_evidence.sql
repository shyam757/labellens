-- Run transactionally through the seed command. All application data stays in labellens.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
SET LOCAL search_path TO pg_catalog, extensions, public;
CREATE SCHEMA IF NOT EXISTS labellens;

CREATE TABLE IF NOT EXISTS labellens.manifest (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    kb_version text NOT NULL
);
CREATE TABLE IF NOT EXISTS labellens.ingredients (
    payload jsonb NOT NULL,
    id text GENERATED ALWAYS AS (payload->>'id') STORED PRIMARY KEY,
    CHECK ((payload->>'record_status' = 'reviewed') IS TRUE)
);
CREATE TABLE IF NOT EXISTS labellens.sources (
    payload jsonb NOT NULL,
    id text GENERATED ALWAYS AS (payload->>'id') STORED PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS labellens.aliases (
    payload jsonb NOT NULL,
    position integer PRIMARY KEY
);
-- A chunk is one atomic claim and its supporting passage, with one source.
CREATE TABLE IF NOT EXISTS labellens.evidence_chunks (
    payload jsonb NOT NULL,
    id text GENERATED ALWAYS AS (payload->>'id') STORED PRIMARY KEY,
    ingredient_id text GENERATED ALWAYS AS (payload->>'ingredient_id') STORED
        NOT NULL REFERENCES labellens.ingredients(id),
    source_id text GENERATED ALWAYS AS (payload->>'source_id') STORED
        NOT NULL REFERENCES labellens.sources(id),
    embedding vector(256) NOT NULL,
    position integer NOT NULL,
    CHECK ((payload->>'review_status' = 'reviewed') IS TRUE)
);
CREATE INDEX IF NOT EXISTS evidence_chunks_ingredient ON labellens.evidence_chunks(ingredient_id);
