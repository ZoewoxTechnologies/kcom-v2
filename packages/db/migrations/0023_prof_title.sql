-- Adetokunbo and Oluwatoyin Ilesanmi are both "Prof.", not "Dr.". Same scope and safety as the
-- name fix: every text, jsonb and text[] column, idempotent, rows without the old wording are not
-- touched. Covers "Dr"/"Dr." before Adetokunbo, Tokunbo, Toyin and Oluwatoyin. Faith Ilesanmi's
-- own "Dr." is unchanged.
-- To narrow the scope, set only_tables to a list such as
--   ARRAY['site_settings', 'page_sections', 'team_members']
-- (NULL means every content table).
-- Left alone on purpose: visitor-submitted and system data (contact messages, subscribers,
-- activity log, auth tables) and generated columns.
DO $$
DECLARE
  col record;
  only_tables constant text[] := NULL;
  pattern constant text := '\mDr\.? (Adetokunbo|Tokunbo|Toyin|Oluwatoyin)';
BEGIN
  FOR col IN
    SELECT c.table_name, c.column_name, c.data_type, c.udt_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c.is_generated = 'NEVER'
      AND (only_tables IS NULL OR c.table_name = ANY (only_tables))
      AND c.table_name NOT IN (
        'contact_messages', 'subscribers', 'activity_log',
        'users', 'sessions', 'accounts', 'verifications', 'rate_limits'
      )
      AND c.table_name NOT LIKE '%drizzle%'
      AND (
        c.data_type IN ('text', 'character varying', 'jsonb')
        OR (c.data_type = 'ARRAY' AND c.udt_name = '_text')
      )
  LOOP
    IF col.data_type = 'jsonb' THEN
      EXECUTE format(
        'UPDATE %I SET %I = regexp_replace(%I::text, %L, %L, %L)::jsonb WHERE %I::text ~ %L',
        col.table_name, col.column_name, col.column_name, pattern, 'Prof. \1', 'g',
        col.column_name, pattern);
    ELSIF col.data_type = 'ARRAY' THEN
      EXECUTE format(
        'UPDATE %I SET %I = ARRAY(SELECT regexp_replace(x, %L, %L, %L) FROM unnest(%I) WITH ORDINALITY AS u(x, i) ORDER BY i) WHERE array_to_string(%I, E''\x1f'') ~ %L',
        col.table_name, col.column_name, pattern, 'Prof. \1', 'g',
        col.column_name, col.column_name, pattern);
    ELSE
      EXECUTE format(
        'UPDATE %I SET %I = regexp_replace(%I, %L, %L, %L) WHERE %I ~ %L',
        col.table_name, col.column_name, col.column_name, pattern, 'Prof. \1', 'g',
        col.column_name, pattern);
    END IF;
  END LOOP;

  -- Adetokunbo's own biography also says plain "Dr. Ilesanmi"; that surname alone is ambiguous
  -- elsewhere (Faith and Oluwatoyin are also Ilesanmi), so it is only rewritten in his row.
  IF only_tables IS NULL OR 'team_members' = ANY (only_tables) THEN
    UPDATE team_members
    SET bio = regexp_replace(bio::text, '\mDr\.? Ilesanmi', 'Prof. Ilesanmi', 'g')::jsonb
    WHERE name ~ 'Adetokunbo' AND bio::text ~ '\mDr\.? Ilesanmi';
  END IF;
END
$$;
