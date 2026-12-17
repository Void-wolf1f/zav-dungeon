$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host '== Refreshing package lock from package.json overrides ==' -ForegroundColor Cyan
npm install --package-lock-only
if ($LASTEXITCODE -ne 0) { throw 'Failed to refresh package-lock.json.' }

Write-Host '== Installing dependencies ==' -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }

Write-Host '== Running syntax and regression tests ==' -ForegroundColor Cyan
npm run check
if ($LASTEXITCODE -ne 0) { throw 'Syntax check failed.' }

npm test
if ($LASTEXITCODE -ne 0) { throw 'Regression tests failed.' }

Write-Host '== Auditing production dependencies ==' -ForegroundColor Cyan
npm run security:check
if ($LASTEXITCODE -ne 0) { throw 'Dependency audit found vulnerabilities.' }

Write-Host ''
Write-Host 'Dependency refresh and checks completed.' -ForegroundColor Green
Write-Host 'Review package-lock.json, then commit it together with package.json.'
