CREATE TABLE `dictations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`day` text NOT NULL,
	`duration_seconds` real NOT NULL,
	`text` text NOT NULL,
	`word_count` integer NOT NULL,
	`words` text,
	`audio_file` text,
	`mode` text NOT NULL,
	`trigger` text,
	`backend` text,
	`realtime_factor` real,
	`decode_ms` integer,
	`fillers` integer,
	`speaker_count` integer,
	`note_id` text
);
--> statement-breakpoint
CREATE INDEX `dictations_day_idx` ON `dictations` (`day`);--> statement-breakpoint
CREATE INDEX `dictations_created_idx` ON `dictations` (`created_at`);--> statement-breakpoint
CREATE TABLE `dictionary` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`term` text NOT NULL,
	`replacement` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meetings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`title` text DEFAULT 'Untitled meeting' NOT NULL,
	`audio_file` text,
	`duration_seconds` real DEFAULT 0 NOT NULL,
	`transcript` text DEFAULT '' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'note' NOT NULL,
	`meeting_id` text
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snippets` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`name` text NOT NULL,
	`shortcut` text DEFAULT '' NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `styles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`name` text NOT NULL,
	`instruction` text DEFAULT '' NOT NULL,
	`is_default` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transforms` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`name` text NOT NULL,
	`instruction` text NOT NULL
);
