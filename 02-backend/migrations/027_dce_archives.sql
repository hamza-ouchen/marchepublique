CREATE TABLE IF NOT EXISTS public.dce_archives (
    reference text PRIMARY KEY REFERENCES public.tenders(reference) ON DELETE CASCADE,
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 22 AND 83886080),
    fetched_at timestamptz NOT NULL DEFAULT now()
);
