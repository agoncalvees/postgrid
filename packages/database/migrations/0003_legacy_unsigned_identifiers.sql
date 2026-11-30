ALTER TABLE "mail_domain" ALTER COLUMN "legacy_id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "mail_operation" ALTER COLUMN "legacy_id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "mail_operation" ALTER COLUMN "resource_id" SET DATA TYPE numeric(20, 0);--> statement-breakpoint
ALTER TABLE "mail_domain" ADD CONSTRAINT "legacy_id_unsigned_int" CHECK ("mail_domain"."legacy_id" <= 4294967295);--> statement-breakpoint
ALTER TABLE "mail_operation" ADD CONSTRAINT "mail_operation_legacy_id_unsigned_int" CHECK ("mail_operation"."legacy_id" <= 4294967295);--> statement-breakpoint
ALTER TABLE "mail_operation" ADD CONSTRAINT "mail_operation_resource_id_unsigned_bigint" CHECK ("mail_operation"."resource_id" between 1 and 18446744073709551615);