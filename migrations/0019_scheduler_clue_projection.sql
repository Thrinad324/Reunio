-- The private clue mirror is also collaborator-only; sync it in the scheduler context.
DROP TRIGGER IF EXISTS private_clues_sync_lookup ON private_clues;
