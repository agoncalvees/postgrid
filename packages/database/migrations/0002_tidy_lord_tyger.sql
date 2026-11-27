CREATE TYPE "public"."mail_operation_status" AS ENUM('pending', 'applied', 'rejected', 'indeterminate');--> statement-breakpoint
CREATE TYPE "public"."manager_invite_state" AS ENUM('pending', 'accepted', 'revoked');--> statement-breakpoint
CREATE TABLE "installation_manager" (
	"provider_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "installation_manager_provider_id_user_id_pk" PRIMARY KEY("provider_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "mail_operation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"server_id" uuid NOT NULL,
	"legacy_id" integer NOT NULL,
	"domain_name" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"status" "mail_operation_status" DEFAULT 'pending' NOT NULL,
	"code" text,
	"resource_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_operation_legacy_id_positive" CHECK ("mail_operation"."legacy_id" > 0)
);
--> statement-breakpoint
CREATE TABLE "manager_invite" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"company_id" text,
	"token_digest" text NOT NULL,
	"state" "manager_invite_state" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manager_invite_token_digest_unique" UNIQUE("token_digest")
);
--> statement-breakpoint
ALTER TABLE "installation_manager" ADD CONSTRAINT "installation_manager_provider_id_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."provider"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_manager" ADD CONSTRAINT "installation_manager_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_operation" ADD CONSTRAINT "mail_operation_provider_id_server_id_mail_server_provider_id_id_fk" FOREIGN KEY ("provider_id","server_id") REFERENCES "public"."mail_server"("provider_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manager_invite" ADD CONSTRAINT "manager_invite_provider_id_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."provider"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manager_invite" ADD CONSTRAINT "manager_invite_provider_id_company_id_company_provider_id_id_fk" FOREIGN KEY ("provider_id","company_id") REFERENCES "public"."company"("provider_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_operation_provider_id_actor_id_created_at_index" ON "mail_operation" USING btree ("provider_id","actor_id","created_at");--> statement-breakpoint
CREATE INDEX "manager_invite_provider_id_state_expires_at_index" ON "manager_invite" USING btree ("provider_id","state","expires_at");