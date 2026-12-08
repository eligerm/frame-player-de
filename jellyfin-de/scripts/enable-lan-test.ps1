# SPDX-License-Identifier: GPL-3.0-or-later
# Explicitly enables the existing lab for named private-LAN test devices only.
# Does not stop processes, change production Jellyfin or open router ports.
param(
    [Parameter(Mandatory=$true)][string]$LanAddress,
    [Parameter(Mandatory=$true)][string[]]$AllowedClientAddresses
)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:USERPROFILE 'DE-Jellyfin-Lab'
function Test-PrivateIPv4([string]$Address) {
    $ip = [Net.IPAddress]::Parse($Address)
    if ($ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork) { return $false }
    $bytes = $ip.GetAddressBytes()
    return $bytes[0] -eq 10 -or ($bytes[0] -eq 192 -and $bytes[1] -eq 168) -or ($bytes[0] -eq 172 -and $bytes[1] -ge 16 -and $bytes[1] -le 31)
}
if (-not (Test-PrivateIPv4 $LanAddress) -or -not (Get-NetIPAddress -AddressFamily IPv4 -IPAddress $LanAddress -ErrorAction SilentlyContinue)) { throw 'Server address must be an assigned private IPv4 LAN address.' }
if ($AllowedClientAddresses.Count -lt 1 -or $AllowedClientAddresses.Count -gt 8) { throw 'Specify one to eight individual test-device IP addresses.' }
foreach ($address in $AllowedClientAddresses) {
    if (-not (Test-PrivateIPv4 $address)) { throw 'Test clients must be individual private IPv4 addresses, not subnets.' }
}
$network = Join-Path $root 'data\config\network.xml'
[xml]$config = Get-Content -LiteralPath $network
if ($config.NetworkConfiguration.InternalHttpPort -ne '8097') { throw 'Unexpected lab HTTP port; nothing changed.' }
$backup = Join-Path $root 'network.before-lan-test.xml'
if (-not (Test-Path -LiteralPath $backup)) { Copy-Item -LiteralPath $network -Destination $backup }
$addresses = $config.NetworkConfiguration.LocalNetworkAddresses
$addresses.RemoveAll()
foreach ($address in @('127.0.0.1', $LanAddress)) {
    $node = $config.CreateElement('string'); $node.InnerText = $address
    [void]$addresses.AppendChild($node)
}
$config.NetworkConfiguration.AutoDiscovery = 'false'
$config.NetworkConfiguration.EnableUPnP = 'false'
$config.NetworkConfiguration.EnableRemoteAccess = 'false'
$config.Save($network)
$name = 'Jellyfin-DE-Lab-Test-Devices'
if (Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue) {
    Get-NetFirewallRule -Name $name | Get-NetFirewallAddressFilter | Set-NetFirewallAddressFilter -RemoteAddress $AllowedClientAddresses
} else {
    New-NetFirewallRule -Name $name -DisplayName 'Jellyfin DE lab - named LAN test devices' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8097 -RemoteAddress $AllowedClientAddresses -Profile Any | Out-Null
}
Write-Output 'Lab LAN bindings and named-client firewall rule configured. Restart only the lab with start-lab.ps1 -Foreground -LanAddress <server LAN IP>.'
