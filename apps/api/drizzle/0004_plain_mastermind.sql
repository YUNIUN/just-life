ALTER TABLE "entry_images" ADD COLUMN "kind" varchar(8) DEFAULT 'image' NOT NULL;--> statement-breakpoint
ALTER TABLE "entry_images" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "entry_images" ADD CONSTRAINT "entry_images_kind_check" CHECK ("entry_images"."kind" in ('image', 'video'));