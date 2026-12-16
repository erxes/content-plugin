CREATE TABLE "content_roles" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_roles_org_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "content_roles_org_key_key" UNIQUE("org_id","key")
);
--> statement-breakpoint
CREATE TABLE "content_team_members" (
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role_id" text NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_team_members_pkey" PRIMARY KEY("org_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "content_team_members" ADD CONSTRAINT "content_team_members_role_fkey" FOREIGN KEY ("org_id","role_id") REFERENCES "public"."content_roles"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_roles');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_team_members');
