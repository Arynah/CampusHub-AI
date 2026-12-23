param(
  [switch]$Initialize,
  [string]$MySQLHome = 'C:\HarmonyCourse\tools\mysql-8.4.10-winx64'
)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path (Join-Path $MySQLHome 'bin\mysqld.exe')).Path
$local = Join-Path $PSScriptRoot 'data'
$data = Join-Path $local 'mysql'
$admin = Join-Path $local '.env.admin'
$log = Join-Path $local 'server.log'
if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 33106) {
  throw '33106 in use. Refusing to start another instance.'
}
$options = @('--no-defaults', "--basedir=`"$MySQLHome`"", "--datadir=`"$data`"", "--log-error=`"$log`"")
if ($Initialize) {
  foreach ($path in @($local, "$PSScriptRoot\..\backend\.env", "$PSScriptRoot\..\backend\.env.test")) {
    if (Test-Path -LiteralPath $path) { throw 'Existing local data or configuration. Refusing to initialize.' }
  }
  New-Item -ItemType Directory -Path $local | Out-Null
  $init = Start-Process -FilePath $exe -ArgumentList ($options + '--initialize') -WindowStyle Hidden -Wait -PassThru
  if ($init.ExitCode -ne 0) { throw 'MySQL initialization failed. Inspect the private server log locally.' }
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  $secret = [BitConverter]::ToString($bytes).Replace('-', '')
  # MySQL reads this file only on the first start, before accepting TCP clients.
  $first = Join-Path $local 'first.sql'
  [IO.File]::WriteAllText($admin, "MYSQL_ADMIN_PASSWORD=$secret")
  [IO.File]::WriteAllText($first, "ALTER USER 'root'@'localhost' IDENTIFIED BY '$secret';")
  $options += "--init-file=`"$first`""
} elseif (!(Test-Path "$data\auto.cnf") -or !(Test-Path $admin)) {
  throw 'No initialized project instance.'
}
$options += @('--bind-address=127.0.0.1','--port=33106','--mysqlx=OFF','--secure-file-priv=NULL')
$server = Start-Process -FilePath $exe -ArgumentList $options -WindowStyle Hidden -PassThru
for ($i=0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 500
  if ($server.HasExited) { break }
  # Windows mysqld can spawn a child to own the socket.
  $listener = Get-NetTCPConnection -LocalPort 33106 -State Listen -ErrorAction SilentlyContinue
  $pidFile = Get-ChildItem -LiteralPath $data -Filter '*.pid' | Select-Object -First 1
  if ($listener -and $pidFile -and $listener.OwningProcess -eq [int](Get-Content -LiteralPath $pidFile.FullName)) {
    & (Join-Path $MySQLHome 'bin\mysqladmin.exe') --no-defaults --protocol=tcp --host=127.0.0.1 --port=33106 --connect-timeout=2 ping 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { continue }
    if ($Initialize) { [IO.File]::WriteAllText($first, '') }
    Write-Output "Project MySQL 127.0.0.1:33106 PID $($listener.OwningProcess)"
    return
  }
}
throw 'MySQL startup failed. Inspect the private server log locally.'
