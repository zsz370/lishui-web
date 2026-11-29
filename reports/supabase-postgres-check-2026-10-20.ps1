$ErrorActionPreference = 'Stop'
$project = 'E:\数媒\lishui-web'
$report = Join-Path $project 'reports\supabase-postgres-2026-10-20.log'
$postgresBin = 'D:\PostgreSQL\bin'
$cluster = Join-Path ([IO.Path]::GetTempPath()) ('lishui-supabase-compat-' + [guid]::NewGuid().ToString('N'))
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$started = $false
function Run-Sql([string] $file) {
    & (Join-Path $postgresBin 'psql.exe') -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $port -U postgres -d postgres -f $file >> $report 2>&1
    if ($LASTEXITCODE -ne 0) { throw ('SQL verification failed: ' + [IO.Path]::GetFileName($file)) }
}
try {
    & (Join-Path $postgresBin 'initdb.exe') -D $cluster -U postgres --auth=trust --encoding=UTF8 --locale=C > $report 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Temporary PostgreSQL initialization failed' }
    $controlArgs = @('-D', $cluster, '-l', (Join-Path $cluster 'server.log'), '-o', ('"-h 127.0.0.1 -p ' + $port + '"'), '-w', 'start')
    $process = Start-Process -FilePath (Join-Path $postgresBin 'pg_ctl.exe') -ArgumentList $controlArgs -WindowStyle Hidden -PassThru
    if (-not $process.WaitForExit(20000)) { throw 'Temporary PostgreSQL startup timed out' }
    if ($process.ExitCode -ne 0) { throw 'Temporary PostgreSQL startup failed' }
    $started = $true
    $fixture = @'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon,authenticated,service_role;
create schema auth;
create table auth.users(id uuid primary key,aud text,role text,email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
alter default privileges for role postgres in schema public revoke select,insert,update,delete on tables from anon,authenticated,service_role;
alter default privileges for role postgres in schema public revoke usage,select on sequences from anon,authenticated,service_role;
'@
    $fixtureFile = Join-Path $cluster 'fixture.sql'
    [IO.File]::WriteAllText($fixtureFile, $fixture, [Text.UTF8Encoding]::new($false))
    Run-Sql $fixtureFile
    Run-Sql (Join-Path $project 'supabase\migrations\202610070001_itinerary_cards.sql')
    Run-Sql (Join-Path $project 'supabase\migrations\202610110001_guide_conversations.sql')
    Run-Sql (Join-Path $project 'supabase\tests\data_api_permissions.sql')
    Run-Sql (Join-Path $project 'supabase\tests\itinerary_cards_rls.sql')
    $conversationFixture = @'
begin;
insert into auth.users(id) values ('e46a802e-5542-4835-9e67-8f0381144011'),('e46a802e-5542-4835-9e67-8f0381144022');
set local role authenticated;
select set_config('request.jwt.claim.sub','e46a802e-5542-4835-9e67-8f0381144011',true);
insert into public.guide_conversations(id,user_id,title) values('e46a802e-5542-4835-9e67-8f0381144044','e46a802e-5542-4835-9e67-8f0381144011','Local database test');
select id,status from public.begin_guide_turn('e46a802e-5542-4835-9e67-8f0381144044','e46a802e-5542-4835-9e67-8f0381144055','{"question":"Local synthetic question"}','e46a802e-5542-4835-9e67-8f0381144066');
select id,status from public.finish_guide_turn('e46a802e-5542-4835-9e67-8f0381144055',1,'complete','{"content":"Local synthetic answer"}','{}',repeat('a',64));
do $$begin
  if (select count(*) from public.guide_turns where status='complete')<>1 then raise exception 'Owner RPC save failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','e46a802e-5542-4835-9e67-8f0381144022',true);
do $$begin
  if exists(select 1 from public.guide_conversations) or exists(select 1 from public.guide_turns) then raise exception 'Foreign rows leaked'; end if;
  update public.guide_conversations set title='foreign change';
  if found then raise exception 'Foreign update allowed'; end if;
  begin
    perform public.begin_guide_turn('e46a802e-5542-4835-9e67-8f0381144044','e46a802e-5542-4835-9e67-8f0381144077','{}','e46a802e-5542-4835-9e67-8f0381144088');
    raise exception 'Foreign RPC allowed';
  exception when sqlstate 'P0002' then null;
  end;
end $$;
rollback;
select 'PASS: owner conversation RPC save, foreign read/update/RPC blocked, fixtures rolled back' as verification;
'@
    $conversationFile = Join-Path $cluster 'conversation.sql'
    [IO.File]::WriteAllText($conversationFile, $conversationFixture, [Text.UTF8Encoding]::new($false))
    Run-Sql $conversationFile
    Write-Output 'PASS: both migrations, explicit Data API privileges, itinerary RLS, conversation RPC and account isolation'
} finally {
    if ($started) {
        $process = Start-Process -FilePath (Join-Path $postgresBin 'pg_ctl.exe') -ArgumentList @('-D', $cluster, '-m', 'fast', '-w', 'stop') -WindowStyle Hidden -PassThru
        [void]$process.WaitForExit(20000)
        if ($process.ExitCode -ne 0) { Write-Warning 'Temporary PostgreSQL did not stop normally' }
    }
    Write-Output ('Temporary synthetic-data cluster: ' + $cluster)
    Write-Output ('Verification log: ' + $report)
}
