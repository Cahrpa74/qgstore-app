CREATE TABLE IF NOT EXISTS public.show_operations (
  show_key text PRIMARY KEY,
  show_name text NOT NULL,
  venue text,
  city_state text,
  start_date date,
  end_date date,
  priced_checkin date,
  priced_checkout date,
  nights integer CHECK (nights IS NULL OR nights BETWEEN 1 AND 60),
  pricing_status text NOT NULL DEFAULT 'pending_pricing'
    CHECK (pricing_status IN ('pending_pricing', 'priced')),
  booking_platform text,
  cancellation_deadline date,
  hotel_offers jsonb NOT NULL DEFAULT '[]'::jsonb,
  leads_count integer NOT NULL DEFAULT 0 CHECK (leads_count >= 0),
  mailshake_campaign_id text,
  mailshake_status text NOT NULL DEFAULT 'not_started',
  signnow_link text,
  signnow_status text,
  generated_campaign_copy text,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.show_operations
  ADD COLUMN IF NOT EXISTS show_key text,
  ADD COLUMN IF NOT EXISTS city_state text,
  ADD COLUMN IF NOT EXISTS priced_checkin date,
  ADD COLUMN IF NOT EXISTS priced_checkout date,
  ADD COLUMN IF NOT EXISTS booking_platform text,
  ADD COLUMN IF NOT EXISTS hotel_offers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS leads_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS generated_campaign_copy text,
  ADD COLUMN IF NOT EXISTS notes text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'show_operations' AND column_name = 'city'
  ) THEN
    EXECUTE 'UPDATE public.show_operations SET city_state = COALESCE(city_state, city)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'show_operations' AND column_name = 'cancellation_provider'
  ) THEN
    EXECUTE 'UPDATE public.show_operations SET booking_platform = COALESCE(booking_platform, cancellation_provider)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'show_operations' AND column_name = 'mailshake_copy'
  ) THEN
    EXECUTE 'UPDATE public.show_operations SET generated_campaign_copy = COALESCE(generated_campaign_copy, mailshake_copy)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'show_operations' AND column_name = 'hotel_options'
  ) THEN
    EXECUTE $sql$
      UPDATE public.show_operations
      SET hotel_offers = hotel_options
      WHERE hotel_offers = '[]'::jsonb AND jsonb_typeof(hotel_options) = 'array'
    $sql$;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'show_operations' AND column_name = 'hotel_name'
  ) THEN
    EXECUTE $sql$
      UPDATE public.show_operations
      SET hotel_offers = jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'hotel_name', hotel_name,
        'hotel_address', hotel_address,
        'rating', hotel_rating,
        'distance', hotel_distance,
        'con_rate', con_rate,
        'tbo_rate', tbo_rate,
        'exclusive_rate', exclusive_rate,
        'regular_rate', regular_rate
      )))
      WHERE hotel_offers = '[]'::jsonb AND hotel_name IS NOT NULL
    $sql$;
  END IF;
END
$$;

UPDATE public.show_operations
SET show_key =
  COALESCE(
    NULLIF(left(regexp_replace(trim(both from regexp_replace(lower(show_name), '[^a-z0-9]+', ' ', 'g')), '\s+', '-', 'g'), 180), ''),
    'show'
  ) || '-' || left(md5(show_name), 12)
WHERE show_key IS NULL OR btrim(show_key) = '';

ALTER TABLE public.show_operations
  ALTER COLUMN show_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS show_operations_show_key_uidx
  ON public.show_operations (show_key);

CREATE INDEX IF NOT EXISTS show_operations_start_date_idx
  ON public.show_operations (start_date ASC NULLS LAST);

CREATE INDEX IF NOT EXISTS show_operations_cancellation_deadline_idx
  ON public.show_operations (cancellation_deadline ASC NULLS LAST);

ALTER TABLE public.show_operations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.show_operations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.show_operations TO service_role;
