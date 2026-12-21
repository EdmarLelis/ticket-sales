-- CreateTable
CREATE TABLE "buyer_ticket_counts" (
    "event_id" UUID NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "purchased" INTEGER NOT NULL,

    CONSTRAINT "buyer_ticket_counts_pkey" PRIMARY KEY ("event_id","buyer_email")
);

-- AddForeignKey
ALTER TABLE "buyer_ticket_counts" ADD CONSTRAINT "buyer_ticket_counts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "buyer_ticket_counts"
    ADD CONSTRAINT "buyer_ticket_counts_purchased_check" CHECK ("purchased" >= 0 AND "purchased" <= 4);
