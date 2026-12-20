-- CreateTable
CREATE TABLE "batches" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "price_in_cents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "available" INTEGER NOT NULL,
    "sales_start_at" TIMESTAMPTZ(3) NOT NULL,
    "sales_end_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "batches_event_id_name_key" ON "batches"("event_id", "name");

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "batches"
    ADD CONSTRAINT "batches_price_in_cents_check" CHECK ("price_in_cents" >= 0),
    ADD CONSTRAINT "batches_quantity_check" CHECK ("quantity" > 0),
    ADD CONSTRAINT "batches_available_check" CHECK ("available" >= 0 AND "available" <= "quantity"),
    ADD CONSTRAINT "batches_sales_window_check" CHECK ("sales_end_at" > "sales_start_at");
