$conns = Get-NetTCPConnection -LocalPort 3890 -State Listen -ErrorAction SilentlyContinue
if ($conns) {
  foreach ($procId in ($conns.OwningProcess | Select-Object -Unique)) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
    if ($p -and ($p.CommandLine -match 'macro-arena' -or $p.CommandLine -match 'server\.js')) {
      Stop-Process -Id $procId -Force
      Write-Host "Stopped old Macro Arena server (PID $procId)"
    }
  }
}
