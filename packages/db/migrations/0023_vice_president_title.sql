-- Vice President's title is "Prof.", not "Dr.". Same scope and safety as the name fix: every
-- text, jsonb and text[] column, idempotent, rows without the old wording are not touched.
-- To narrow the scope, set only_tables to a list such as
--   ARRAY['site_settings', 'page_sections', 'team_members']
-- (NULL means every content table).
-- Left alone on purpose: visitor-submitted and system data (contact messages, subscribers,
-- activity log, auth tables) and generated columns.
DO $$
DECLARE
  col record;
  only_tables constant text[] := NULL;
  old_text constant text := 'Dr. Oluwatoyin';
  new_text constant text := 'Prof. Oluwatoyin';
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
        'UPDATE %I SET %I = replace(%I::text, %L, %L)::jsonb WHERE %I::text LIKE %L',
        col.table_name, col.column_name, col.column_name, old_text, new_text,
        col.column_name, '%' || old_text || '%');
    ELSIF col.data_type = 'ARRAY' THEN
      EXECUTE format(
        'UPDATE %I SET %I = ARRAY(SELECT replace(x, %L, %L) FROM unnest(%I) WITH ORDINALITY AS u(x, i) ORDER BY i) WHERE array_to_string(%I, E''\x1f'') LIKE %L',
        col.table_name, col.column_name, old_text, new_text,
        col.column_name, col.column_name, '%' || old_text || '%');
    ELSE
      EXECUTE format(
        'UPDATE %I SET %I = replace(%I, %L, %L) WHERE %I LIKE %L',
        col.table_name, col.column_name, col.column_name, old_text, new_text,
        col.column_name, '%' || old_text || '%');
    END IF;
  END LOOP;
END
$$;
