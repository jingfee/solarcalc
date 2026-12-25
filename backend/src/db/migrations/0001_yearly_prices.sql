CREATE TABLE `yearly_prices` (
	`year` integer PRIMARY KEY NOT NULL,
	`flat_grid_price` real NOT NULL,
	`summer_time_of_use_grid_price` real NOT NULL,
	`feed_in_price` real NOT NULL,
	`tax_reduction` real NOT NULL
);
