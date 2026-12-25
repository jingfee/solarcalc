CREATE TABLE `months` (
	`month` text PRIMARY KEY NOT NULL,
	`bought` real NOT NULL,
	`produced` real NOT NULL,
	`sold` real NOT NULL,
	`time_of_use_grid_price` real,
	`fifteen_minute_supply_price` real NOT NULL,
	`fixed_fee` real,
	`variable_supply_price` real NOT NULL,
	`supply_earnings` real NOT NULL
);
