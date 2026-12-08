# SPDX-License-Identifier: GPL-3.0-or-later
# Starts only the isolated lab. Never stops or modifies the production service.
param([string]$Root = (Join-Path $env:USERPROFILE 'DE-Jellyfin-Lab'), [switch]$ApiOnly, [switch]$Foreground, [string]$LanAddress = '')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Root = [IO.Path]::GetFullPath($Root).TrimEnd('\')
$expected = [IO.Path]::GetFullPath((Join-Path $env:USERPROFILE 'DE-Jellyfin-Lab')).TrimEnd('\')
if ($Root -ne $expected) { throw 'This development launcher requires the dedicated user-profile lab directory.' }
$port = 8097
if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) { throw 'Development port is occupied; no process was stopped.' }
$data = Join-Path $Root 'data'
$config = Join-Path $data 'config'
$cache = Join-Path $Root 'cache'
$log = Join-Path $Root 'logs'
$web = Join-Path $Root 'web-source\dist'
$exe = Join-Path $Root 'server-build\jellyfin.exe'
$ffmpeg = Join-Path $Root 'tools\ffmpeg\ffmpeg.exe'
$prerequisites = @($exe, $ffmpeg)
if (-not $ApiOnly) { $prerequisites += (Join-Path $web 'index.html') }
foreach ($path in $prerequisites) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Build prerequisite missing: $path" }
}
foreach ($path in @($data, $config, $cache, $log)) { New-Item -ItemType Directory -Path $path -Force | Out-Null }
$network = Join-Path $config 'network.xml'
if (-not (Test-Path -LiteralPath $network)) {
    @'
<?xml version="1.0" encoding="utf-8"?>
<NetworkConfiguration>
  <InternalHttpPort>8097</InternalHttpPort><PublicHttpPort>8097</PublicHttpPort>
  <InternalHttpsPort>8921</InternalHttpsPort><PublicHttpsPort>8921</PublicHttpsPort>
  <EnableHttps>false</EnableHttps><RequireHttps>false</RequireHttps>
  <AutoDiscovery>false</AutoDiscovery><EnableUPnP>false</EnableUPnP>
  <EnableIPv4>true</EnableIPv4><EnableIPv6>false</EnableIPv6>
  <EnableRemoteAccess>false</EnableRemoteAccess>
  <LocalNetworkAddresses><string>127.0.0.1</string></LocalNetworkAddresses>
</NetworkConfiguration>
'@ | Set-Content -LiteralPath $network -Encoding UTF8
}
[xml]$net = Get-Content -LiteralPath $network
$expectedAddresses = @('127.0.0.1')
if ($LanAddress) {
    if (-not (Get-NetIPAddress -AddressFamily IPv4 -IPAddress $LanAddress -ErrorAction SilentlyContinue)) { throw 'LAN address is not assigned to this computer.' }
    $expectedAddresses += $LanAddress
}
$actualAddresses = @($net.NetworkConfiguration.LocalNetworkAddresses.string)
if ($net.NetworkConfiguration.InternalHttpPort -ne '8097' -or (Compare-Object ($expectedAddresses | Sort-Object) ($actualAddresses | Sort-Object))) {
    throw 'Lab binding does not match the explicitly selected loopback/LAN mode. No server was started.'
}
# Process-local feature flag; no system environment or production configuration changes.
$env:JELLYFIN_DE_AUDIO = '1'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$arguments = @('--datadir', $data, '--configdir', $config, '--cachedir', $cache, '--logdir', $log, '--ffmpeg', $ffmpeg, '--service')
if ($ApiOnly) { $arguments += '--nowebclient' } else { $arguments += @('--webdir', $web) }
if ($Foreground) {
    # Windows OpenSSH may terminate detached child processes when a session
    # closes. Keep this development session alive instead of installing a service.
    Write-Output 'Running the isolated lab in this foreground session on port 8097 with the verified bindings.'
    $ErrorActionPreference = 'Continue'
    & $exe @arguments *> (Join-Path $log 'launcher.foreground.log')
    exit $LASTEXITCODE
}
$quotedArguments = ($arguments | ForEach-Object { '"' + $_ + '"' }) -join ' '
$process = Start-Process -FilePath $exe -ArgumentList $quotedArguments -PassThru -WorkingDirectory $Root -RedirectStandardOutput (Join-Path $log 'launcher.stdout.log') -RedirectStandardError (Join-Path $log 'launcher.stderr.log')
$process.Id | Set-Content -LiteralPath (Join-Path $Root 'lab.pid')
Write-Output "Isolated Jellyfin DE started as PID $($process.Id), loopback port $port. Production port 8096 unchanged."
