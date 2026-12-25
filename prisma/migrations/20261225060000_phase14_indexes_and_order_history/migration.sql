-- Phase 14 non-destructive additive upgrade:
-- 1) Composite indexes for catalog search and order history latency
-- 2) OrderStatusHistory table with foreign key to orders

CREATE INDEX IF NOT EXISTS "restaurants_is_open_rating_idx" ON "restaurants"("is_open", "rating");
CREATE INDEX IF NOT EXISTS "restaurants_city_is_open_rating_idx" ON "restaurants"("city", "is_open", "rating");
CREATE INDEX IF NOT EXISTS "restaurants_cuisine_is_open_idx" ON "restaurants"("cuisine", "is_open");

CREATE INDEX IF NOT EXISTS "dishes_restaurant_id_rating_idx" ON "dishes"("restaurant_id", "rating");
CREATE INDEX IF NOT EXISTS "dishes_veg_type_jain_friendly_price_idx" ON "dishes"("veg_type", "jain_friendly", "price");
CREATE INDEX IF NOT EXISTS "dishes_price_rating_idx" ON "dishes"("price", "rating");

CREATE INDEX IF NOT EXISTS "orders_session_id_created_at_idx" ON "orders"("session_id", "created_at");

CREATE TABLE IF NOT EXISTS "order_status_history" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "note" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "order_status_history_order_id_changed_at_idx" ON "order_status_history"("order_id", "changed_at");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'order_status_history_order_id_fkey'
    ) THEN
        ALTER TABLE "order_status_history"
        ADD CONSTRAINT "order_status_history_order_id_fkey"
        FOREIGN KEY ("order_id") REFERENCES "orders"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
