CREATE TABLE IF NOT EXISTS public.show_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  show_name text NOT NULL UNIQUE,
  venue text,
  city text,
  start_date date,
  end_date date,
  cancellation_provider text CHECK (cancellation_provider IN ('TBO', 'Travellanda')),
  cancellation_deadline date,
  hotel_name text,
  hotel_address text,
  hotel_rating text,
  hotel_distance text,
  con_rate numeric(12, 2) CHECK (con_rate IS NULL OR con_rate >= 0),
  tbo_rate numeric(12, 2) CHECK (tbo_rate IS NULL OR tbo_rate >= 0),
  exclusive_rate numeric(12, 2) CHECK (exclusive_rate IS NULL OR exclusive_rate >= 0),
  regular_rate numeric(12, 2) CHECK (regular_rate IS NULL OR regular_rate >= 0),
  nights integer CHECK (nights IS NULL OR nights BETWEEN 1 AND 60),
  hotel_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  pricing_status text NOT NULL DEFAULT 'pending_pricing'
    CHECK (pricing_status IN ('pending_pricing', 'priced')),
  mailshake_status text NOT NULL DEFAULT 'not_started',
  mailshake_campaign_id text,
  mailshake_stats jsonb,
  mailshake_copy text,
  signnow_link text,
  signnow_status text,
  signnow_document_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS show_operations_start_date_idx
  ON public.show_operations (start_date ASC NULLS LAST);

CREATE INDEX IF NOT EXISTS show_operations_cancellation_deadline_idx
  ON public.show_operations (cancellation_deadline ASC NULLS LAST);

ALTER TABLE public.show_operations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.show_operations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.show_operations TO service_role;
