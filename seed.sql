INSERT INTO campus_locations(name) SELECT 'Main entrance' WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE name='Main entrance');
INSERT INTO campus_locations(name) SELECT 'Food area' WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE name='Food area');
INSERT INTO campus_locations(name) SELECT 'Parking area' WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE name='Parking area');
INSERT INTO campus_locations(name) SELECT 'Recreation area' WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE name='Recreation area');
INSERT INTO campus_locations(name) SELECT 'Shared public area' WHERE NOT EXISTS (SELECT 1 FROM campus_locations WHERE name='Shared public area');
