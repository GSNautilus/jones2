-- Five players (DESIGN decision log 2026-11-03): host_create_game takes one to
-- five. Only the player-count check changes; `create or replace` keeps the
-- grants from 20261002000000_hosting.sql.
create or replace function public.host_create_game(p_name text, p_config jsonb, p_state jsonb)
returns table (game_id uuid, player_id text, name text, token text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  g uuid;
  p jsonb;
  t text;
begin
  perform public.require_host();
  if p_config->>'ruleset' is distinct from 'classic' then
    raise exception 'online games use the classic rules' using errcode = '22023';
  end if;
  if jsonb_typeof(p_config->'players') is distinct from 'array'
     or jsonb_array_length(p_config->'players') not between 1 and 5 then
    raise exception 'a game has one to five players' using errcode = '22023';
  end if;
  if (p_state->'config') is distinct from p_config or (p_state->>'week') is distinct from '1' then
    raise exception 'the starting state does not match the settings' using errcode = '22023';
  end if;

  insert into public.games (name, config) values (coalesce(nullif(trim(p_name), ''), 'Family game'), p_config)
    returning id into g;
  for p in select * from jsonb_array_elements(p_config->'players') loop
    t := public.new_link_token();
    insert into public.seats (game_id, player_id, name, token_hash, link)
      values (g, p->>'id', p->>'name', public.link_hash(t), t);
  end loop;
  insert into public.snapshots (game_id, week, state)
    values (g, 1, jsonb_set(p_state, '{history}', '[]'::jsonb));

  return query select s.game_id, s.player_id, s.name, s.link
    from public.seats s where s.game_id = g order by s.player_id;
end;
$$;
