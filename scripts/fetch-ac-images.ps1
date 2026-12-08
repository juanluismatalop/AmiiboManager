# Compila el crypto a CommonJS y descarga las imagenes de Animal Crossing.
# Uso: powershell -ExecutionPolicy Bypass -File scripts/fetch-ac-images.ps1

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Tmp = Join-Path $Root ".tmp-ac-images"

Push-Location $Root
try {
    New-Item -ItemType Directory -Force -Path $Tmp | Out-Null

    npx tsc src/nfc/amiiboCrypto.ts `
        --ignoreConfig `
        --ignoreDeprecations 6.0 `
        --outDir .tmp-ac-images `
        --module commonjs `
        --target es2020 `
        --esModuleInterop `
        --skipLibCheck
    if ($LASTEXITCODE -ne 0) { throw "tsc ha fallado" }

    Copy-Item (Join-Path $PSScriptRoot "fetch-ac-images.js") (Join-Path $Tmp "run-fetch-ac.js") -Force
    node (Join-Path $Tmp "run-fetch-ac.js")
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
