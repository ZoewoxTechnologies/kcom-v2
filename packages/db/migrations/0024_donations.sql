CREATE TABLE "donations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"amount_kobo" bigint NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"fee_kobo" bigint,
	"channel" text,
	"donor_name" text NOT NULL,
	"donor_email" text NOT NULL,
	"anonymous" boolean DEFAULT false NOT NULL,
	"fund" text DEFAULT 'partnership' NOT NULL,
	"note" text,
	"kind" text DEFAULT 'one_off' NOT NULL,
	"plan_code" text,
	"subscription_code" text,
	"customer_code" text,
	"paystack_transaction_id" text,
	"paid_at" timestamp with time zone,
	"receipt_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "donations_reference_unique" UNIQUE("reference"),
	CONSTRAINT "donations_status_valid" CHECK ("donations"."status" IN ('pending', 'paid', 'failed', 'abandoned', 'refunded', 'disputed')),
	CONSTRAINT "donations_kind_valid" CHECK ("donations"."kind" IN ('one_off', 'recurring_first', 'recurring_renewal')),
	CONSTRAINT "donations_amount_positive" CHECK ("donations"."amount_kobo" > 0)
);
--> statement-breakpoint
CREATE TABLE "paystack_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dedupe_key" text NOT NULL,
	"type" text NOT NULL,
	"reference" text,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"error" text,
	CONSTRAINT "paystack_events_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE INDEX "donations_status_created_at_idx" ON "donations" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "donations_donor_email_idx" ON "donations" USING btree ("donor_email");--> statement-breakpoint
CREATE INDEX "donations_subscription_code_idx" ON "donations" USING btree ("subscription_code");--> statement-breakpoint
CREATE INDEX "paystack_events_reference_idx" ON "paystack_events" USING btree ("reference");