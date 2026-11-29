ALTER TABLE public.tenders
    ADD COLUMN IF NOT EXISTS lot_details jsonb NOT NULL DEFAULT '[]'::jsonb;
