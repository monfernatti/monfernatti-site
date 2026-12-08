-- Monfernatti Imóveis · atualização 005 (2026-12-08)
-- Aba Notícias: artigos semanais sobre o mercado imobiliário, publicados automaticamente pelo Claude.
-- Pode rodar mais de uma vez sem problema.
--
-- Como funciona:
--   * Visitantes leem as notícias publicadas.
--   * Quem entra no CRM como gestor pode ocultar, editar ou apagar.
--   * A rotina semanal publica pela função publicar_noticia(chave, artigo). A chave fica só no banco
--     (tabela noticias_chave, sem acesso pelo site) e numa cópia privada do projeto; ela NÃO vai para o GitHub.

create table if not exists public.noticias (
  id text primary key,                                   -- slug, ex.: "juros-financiamento-caixa-dezembro-2026"
  data jsonb not null default '{}'::jsonb,               -- {titulo, resumo, corpo, categoria, data, imagem, imagemCredito, fontes:[{nome,url}], publicado}
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.noticias enable row level security;

drop policy if exists ler_noticias on public.noticias;
create policy ler_noticias on public.noticias for select
  using (coalesce(data->>'publicado','true') <> 'false' or public.eh_admin());
drop policy if exists gestor_noticias on public.noticias;
create policy gestor_noticias on public.noticias for all to authenticated
  using (public.eh_gestor()) with check (public.eh_gestor());

-- Chave da rotina automática: tabela sem nenhuma política = ninguém lê pelo site.
create table if not exists public.noticias_chave (
  id int primary key default 1 check (id = 1),
  chave text not null
);
alter table public.noticias_chave enable row level security;

create or replace function public.publicar_noticia(chave text, artigo jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  slug text := artigo->>'slug';
  d jsonb;
begin
  if chave is null or length(chave) < 24
     or not exists(select 1 from public.noticias_chave k where k.chave = publicar_noticia.chave) then
    raise exception 'chave inválida';
  end if;
  if slug is null or slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(slug) > 120 then
    raise exception 'slug inválido';
  end if;
  if coalesce(length(artigo->>'titulo'),0) not between 10 and 200 then raise exception 'título inválido'; end if;
  if coalesce(length(artigo->>'corpo'),0) < 200 then raise exception 'corpo curto demais'; end if;
  if length(artigo::text) > 40000 then raise exception 'artigo grande demais'; end if;
  if coalesce(artigo->>'imagem','') <> '' and artigo->>'imagem' !~ '^https://' then raise exception 'imagem inválida'; end if;
  d := (artigo - 'slug') || jsonb_build_object(
    'publicado', true,
    'data', coalesce(nullif(artigo->>'data',''), to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD')),
    'autor', 'Claude');
  insert into public.noticias (id, data) values (slug, d)
    on conflict (id) do update set data = excluded.data, atualizado_em = now();
  return slug;
end $$;

revoke all on function public.publicar_noticia(text, jsonb) from public;
grant execute on function public.publicar_noticia(text, jsonb) to anon, authenticated;

select 'ok' as resultado, (select count(*) from public.noticias) as noticias,
       (select count(*) from public.noticias_chave) as chave_configurada;
