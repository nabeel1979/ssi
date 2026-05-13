# تشغيل init.sql على مثيل SQL Server 2014 (يستخدم sqlcmd من ODBC 110 لتفادي مشاكل TLS مع الخادم الحديث)
param(
  [string]$ServerInstance = "localhost\SQL2014",
  [string]$SqlCmd = "C:\Program Files\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE",
  [string]$Script = "$PSScriptRoot\init.sql"
)

if (-not (Test-Path $SqlCmd)) {
  Write-Error "لم يُعثر على: $SqlCmd — ثبّت أدوات SQL Server أو عدّل المسار."
  exit 1
}
if (-not (Test-Path $Script)) {
  Write-Error "لم يُعثر على السكربت: $Script"
  exit 1
}

& $SqlCmd -S $ServerInstance -E -i $Script
exit $LASTEXITCODE
