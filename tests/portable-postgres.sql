CREATE ROLE proofloop LOGIN PASSWORD 'portable-ci-only';
CREATE SCHEMA proofloop AUTHORIZATION proofloop;
ALTER ROLE proofloop IN DATABASE proofloop SET search_path TO proofloop;
