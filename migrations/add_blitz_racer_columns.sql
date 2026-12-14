-- Blitz Racer columns (PostgreSQL). Only adds columns; changes no existing data.
begin;

alter table game_rooms
  add column if not exists mode       text  default 'classic',
  add column if not exists mode_state jsonb default '{}'::jsonb;

alter table players
  add column if not exists car         text,
  add column if not exists finished_at timestamp;

commit;

-- Check 1: the four columns, with their types, defaults and nullability
select table_name, column_name, data_type, column_default, is_nullable
from information_schema.columns
where (table_name = 'game_rooms' and column_name in ('mode', 'mode_state'))
   or (table_name = 'players'    and column_name in ('car', 'finished_at'))
order by table_name, column_name;

-- Check 2: run straight after migrating. rooms_changed should be 0.
select count(*) as rooms,
       count(*) filter (where mode is distinct from 'classic'
                           or mode_state is distinct from '{}'::jsonb) as rooms_changed
from game_rooms;
