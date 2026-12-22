-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('confirmed', 'cancelled');

-- AlterTable
ALTER TABLE "orders"
    ADD COLUMN "status" "order_status" NOT NULL DEFAULT 'confirmed',
    ADD COLUMN "cancelled_at" TIMESTAMPTZ(3);

ALTER TABLE "orders"
    ADD CONSTRAINT "orders_cancelled_at_check" CHECK (("status" = 'cancelled') = ("cancelled_at" IS NOT NULL));
