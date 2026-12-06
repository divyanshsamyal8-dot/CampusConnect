-- ============================================================================
-- Campus Connect Migration 002:
-- Canteen UPI Payment & Manual Order Confirmation Workflow
-- Safe, additive, idempotent; preserves existing menu_items, orders & order_items.
-- ============================================================================

BEGIN;

-- 1. Ensure identity order_number starts at >= 1001 (displayed as CC1001, CC1002, ...)
DO $$
DECLARE
  v_next_num bigint;
BEGIN
  SELECT GREATEST(1001, COALESCE((SELECT MAX(order_number) + 1 FROM public.orders), 1001))
    INTO v_next_num;
  EXECUTE format('ALTER TABLE public.orders ALTER COLUMN order_number RESTART WITH %s', v_next_num);
END $$;

-- 2. Additive payment & verification tracking columns on public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_code TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'upi',
  ADD COLUMN IF NOT EXISTS payment_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_rejected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS admin_email_notified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

-- Backfill order_code on any existing rows
UPDATE public.orders
SET order_code = 'CC' || order_number::text
WHERE order_code IS NULL AND order_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_code
  ON public.orders(order_code)
  WHERE order_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_user_idempotency
  ON public.orders(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON public.orders(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status_req
  ON public.orders(payment_status, payment_requested_at DESC NULLS LAST);

-- 3. Update status and payment_status CHECK constraints while preserving legacy values
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS valid_order_status;

ALTER TABLE public.orders
  ADD CONSTRAINT valid_order_status
  CHECK (status IN (
    'pending_payment',
    'payment_verification_pending',
    'confirmed',
    'preparing',
    'ready',
    'completed',
    'rejected',
    'cancelled',
    'received'
  ));

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS valid_payment_status;

ALTER TABLE public.orders
  ADD CONSTRAINT valid_payment_status
  CHECK (payment_status IN (
    'pending',
    'verification_pending',
    'verified',
    'rejected',
    'paid',
    'failed',
    'refunded'
  ));

ALTER TABLE public.orders
  ALTER COLUMN status SET DEFAULT 'pending_payment';

-- 4. Update RLS policies on public.orders & public.order_items
--    Students can only view their own orders/items and cannot verify/confirm their own orders.
DROP POLICY IF EXISTS "Students can place their own orders" ON public.orders;
CREATE POLICY "Students can place their own orders" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status IN ('pending_payment', 'received')
    AND payment_status = 'pending'
  );

DROP POLICY IF EXISTS "Students can view their own orders" ON public.orders;
CREATE POLICY "Students can view their own orders" ON public.orders
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can add items to their own orders" ON public.order_items;
CREATE POLICY "Students can add items to their own orders" ON public.order_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = auth.uid()
        AND o.status IN ('pending_payment', 'received')
    )
  );

DROP POLICY IF EXISTS "Students can view their own order items" ON public.order_items;
CREATE POLICY "Students can view their own order items" ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = auth.uid()
    )
  );

COMMIT;
