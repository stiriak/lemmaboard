ALTER TABLE "notebooks" ADD COLUMN "default_paper_colour" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "paper_colour" text DEFAULT 'auto' NOT NULL;