# Compila el crypto a CommonJS y lo valida contra data/.
# Uso: powershell -ExecutionPolicy Bypass -File scripts/validate-crypto.ps1

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Tmp = Join-Path $Root ".tmp-validate"

Push-Location $Root
try {
    New-Item -ItemType Directory -Force -Path $Tmp | Out-Null

    npx tsc src/nfc/amiiboCrypto.ts `
        --ignoreConfig `
        --ignoreDeprecations 6.0 `
        --outDir .tmp-validate `
        --module commonjs `
        --target es2020 `
        --esModuleInterop `
        --skipLibCheck
    if ($LASTEXITCODE -ne 0) { throw "tsc ha fallado" }

    Copy-Item (Join-Path $PSScriptRoot "validate-crypto.js") (Join-Path $Tmp "run-validate.js") -Force
    node (Join-Path $Tmp "run-validate.js")
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
