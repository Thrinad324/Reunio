CREATE UNIQUE INDEX IF NOT EXISTS verification_attempts_unique_slot ON verification_attempts(match_id, user_id, attempt_number);
