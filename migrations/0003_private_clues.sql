CREATE TABLE IF NOT EXISTS private_clues (report_id BIGINT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE, user_id TEXT NOT NULL, clue_one TEXT NOT NULL, clue_two TEXT NOT NULL, clue_three TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
INSERT INTO private_clues(report_id,user_id,clue_one,clue_two,clue_three)
SELECT id,user_id,split_part(private_clue,';',1),split_part(private_clue,';',2),split_part(private_clue,';',3)
FROM reports WHERE private_clue <> '' AND array_length(string_to_array(private_clue,';'),1)=3
ON CONFLICT(report_id) DO NOTHING;
UPDATE reports SET private_clue='' WHERE private_clue<>'';