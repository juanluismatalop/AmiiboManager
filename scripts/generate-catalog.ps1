# Genera src/data/catalog.ts, src/data/thumbs.ts y assets/amiibo-thumbs/*
# a partir de las carpetas data/ (dumps .bin de 540 bytes + imagenes .png/.jpg).
# Ejecutar desde la raiz del proyecto:
#   powershell -ExecutionPolicy Bypass -File scripts/generate-catalog.ps1

param(
    [string]$DataDir = (Join-Path $PSScriptRoot "..\data"),
    [string]$Root    = (Join-Path $PSScriptRoot ".."),
    [int]$ThumbSize  = 160
)
$ErrorActionPreference = "Stop"
$DataDir = (Resolve-Path $DataDir).Path
Add-Type -AssemblyName System.Drawing

# Mapa opcional (lo genera scripts/fetch-ac-images.ps1) que empareja cada dump de
# Animal Crossing con su imagen por ID de amiibo, evitando ambiguedades de nombre.
$AcMapPath = Join-Path $DataDir "ac-image-map.json"
$acMap = @{}
if (Test-Path $AcMapPath) {
    $acJson = Get-Content $AcMapPath -Raw | ConvertFrom-Json
    foreach ($p in $acJson.PSObject.Properties) { $acMap[$p.Name] = $p.Value }
    Write-Host "Mapa de imagenes AC: $($acMap.Count) entradas"
}

$ThumbsDir = Join-Path $Root "assets\amiibo-thumbs"
$SrcDataDir = Join-Path $Root "src\data"
New-Item -ItemType Directory -Force -Path $ThumbsDir | Out-Null
New-Item -ItemType Directory -Force -Path $SrcDataDir | Out-Null

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8)
}

function ConvertTo-Ascii($s) {
    if ([string]::IsNullOrEmpty($s)) { return "" }
    $norm = $s.Normalize([System.Text.NormalizationForm]::FormD)
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $norm.ToCharArray()) {
        if ([System.Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne [System.Globalization.UnicodeCategory]::NonSpacingMark) {
            [void]$sb.Append($ch)
        }
    }
    return $sb.ToString()
}

function Get-NormalizedName($fileName) {
    $s = [System.IO.Path]::GetFileNameWithoutExtension($fileName)
    $s = ConvertTo-Ascii $s
    $s = $s.ToLowerInvariant()
    $s = $s -replace '\[[^\]]*\]', ''          # quita [AC], [HHD], etc.
    $s = $s.Trim()
    $s = $s -replace '^\d+\s*[-._]\s*', ''      # quita numeros de carta "001 - "
    $s = $s -replace '&', 'and'
    $s = $s -replace '[^a-z0-9]', ''           # deja solo alfanumerico
    return $s
}

function Get-Slug($text) {
    $s = ConvertTo-Ascii $text
    $s = $s.ToLowerInvariant()
    $s = $s -replace '&', 'and'
    $s = $s -replace '[^a-z0-9]+', '-'
    $s = $s.Trim('-')
    if ([string]::IsNullOrEmpty($s)) { $s = "item" }
    return $s
}

function Format-SeriesName($folder) {
    $s = $folder
    $s = $s -replace '\s*Amiibo Cards$', ''
    $s = $s -replace '\s*Amiibo$', ''
    $s = $s.Trim()
    return $s
}

# 1) Recolectar bins
$binFiles = Get-ChildItem -Path $DataDir -Recurse -Filter *.bin -File |
    Where-Object { $_.FullName -notmatch '\\!Essential Files\\' }

Write-Host "Bins encontrados: $($binFiles.Count)"

# 2) Recolectar imagenes agrupadas por serie (primer segmento de carpeta)
$imageMap = @{}
$imgFiles = Get-ChildItem -Path $DataDir -Recurse -File |
    Where-Object { $_.Extension -match '^\.(png|jpg|jpeg)$' }
foreach ($img in $imgFiles) {
    $rel = $img.FullName.Substring($DataDir.Length).TrimStart('\')
    $top = ($rel -split '\\')[0]
    if (-not $imageMap.ContainsKey($top)) { $imageMap[$top] = @() }
    $imageMap[$top] += $img
}
Write-Host "Imagenes encontradas: $($imgFiles.Count)"

# 3) Indexar imagenes por nombre normalizado (por serie)
$imgIndex = @{}   # serie -> @{ normName = FileInfo }
foreach ($top in $imageMap.Keys) {
    $idx = @{}
    foreach ($img in $imageMap[$top]) {
        $n = Get-NormalizedName $img.Name
        if ([string]::IsNullOrEmpty($n)) { continue }
        if (-not $idx.ContainsKey($n)) { $idx[$n] = $img }
    }
    $imgIndex[$top] = $idx
}

# 4) Generar miniaturas y mapa
$thumbRequires = New-Object System.Collections.Generic.List[string]
$thumbByPath = @{}
$thumbCount = 0

function Get-ThumbKey($imgFile) {
    $key = Get-Slug ($imgFile.FullName.Substring($DataDir.Length).TrimStart('\'))
    $key = $key -replace '\.(png|jpg|jpeg)$',''
    $out = Join-Path $ThumbsDir ($key + ".png")
    if (-not $thumbByPath.ContainsKey($imgFile.FullName)) {
        try {
            $img = [System.Drawing.Image]::FromFile($imgFile.FullName)
            $bmp = New-Object System.Drawing.Bitmap $ThumbSize, $ThumbSize
            $g = [System.Drawing.Graphics]::FromImage($bmp)
            $g.Clear([System.Drawing.Color]::Transparent)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $scale = [Math]::Min($ThumbSize / $img.Width, $ThumbSize / $img.Height)
            $w = [int][Math]::Max(1, [Math]::Round($img.Width * $scale))
            $h = [int][Math]::Max(1, [Math]::Round($img.Height * $scale))
            $x = [int](($ThumbSize - $w) / 2)
            $y = [int](($ThumbSize - $h) / 2)
            $g.DrawImage($img, $x, $y, $w, $h)
            $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
            $g.Dispose(); $bmp.Dispose(); $img.Dispose()
            $script:thumbCount++
        } catch {
            Write-Warning "No se pudo procesar $($imgFile.Name): $($_.Exception.Message)"
            return $null
        }
        $thumbByPath[$imgFile.FullName] = $key
    }
    return $thumbByPath[$imgFile.FullName]
}

function Find-Image($top, $binName) {
    if (-not $imgIndex.ContainsKey($top)) { return $null }
    $idx = $imgIndex[$top]
    $key = Get-NormalizedName $binName
    if ([string]::IsNullOrEmpty($key)) { return $null }
    if ($idx.ContainsKey($key)) { return $idx[$key] }
    $best = $null; $bestLen = -1
    foreach ($k in $idx.Keys) {
        if ($k.StartsWith($key) -or $key.StartsWith($k)) {
            $len = [Math]::Min($k.Length, $key.Length)
            if ($len -gt $bestLen) { $bestLen = $len; $best = $idx[$k] }
        }
    }
    return $best
}

# 5) Construir catalogo
$entries = New-Object System.Collections.Generic.List[string]
$matchedThumbs = 0
$seriesSeen = @{}
$counter = 0

foreach ($bin in $binFiles) {
    $counter++
    $rel = $bin.FullName.Substring($DataDir.Length).TrimStart('\')
    $segments = $rel -split '\\'
    $top = $segments[0]
    $series = Format-SeriesName $top
    $sub = ""
    if ($segments.Count -gt 2) {
        $sub = ($segments[1..($segments.Count - 2)] -join ' / ')
    }
    $rawName = [System.IO.Path]::GetFileNameWithoutExtension($bin.Name)
    $name = $rawName
    $name = $name -replace '^\[[^\]]*\]\s*', ''      # quita [AC]
    $name = $name -replace '^\d+\s*[-._]\s*', ''      # quita "001 - "
    $name = $name.Trim()
    if ([string]::IsNullOrEmpty($name)) { $name = $rawName }

    $id = Get-Slug ($rel -replace '\.bin$','')
    $seriesSeen[$series] = $true

    $origBytes = [System.IO.File]::ReadAllBytes($bin.FullName)
    $origLen = $origBytes.Length
    if ($origLen -gt 540) { $origBytes = $origBytes[0..539] }
    # Escribibles: dumps estandar de 540 bytes o los de 572 (540 validos + 32 de cola).
    # Excepcion: Pikmin.bin no supera la verificacion HMAC (dump corrupto).
    $writable = (($origLen -eq 540) -or ($origLen -eq 572)) -and -not ($rel -eq 'Pikmin Amiibo\Pikmin.bin')
    if (-not $writable) { Write-Warning "No escribible ($origLen bytes): $rel" }
    $writableJson = if ($writable) { 'true' } else { 'false' }
    $b64 = [Convert]::ToBase64String($origBytes)

    # miniatura: primero el mapa explicito (Animal Crossing, emparejado por ID),
    # luego la busqueda por nombre dentro de la carpeta de la serie.
    $thumbKey = $null
    $imgFile = $null
    $relKey = $rel -replace '\\', '/'
    if ($acMap.ContainsKey($relKey)) {
        $candidate = Join-Path $DataDir ($acMap[$relKey] -replace '/', '\')
        if (Test-Path $candidate) { $imgFile = Get-Item $candidate }
    }
    if (-not $imgFile) { $imgFile = Find-Image $top $bin.Name }
    if ($imgFile) {
        $tk = Get-ThumbKey $imgFile
        if ($tk) { $thumbKey = $tk; $matchedThumbs++ }
    }

    $nameJson    = ConvertTo-Json $name    -Compress
    $seriesJson  = ConvertTo-Json $series  -Compress
    $subJson     = ConvertTo-Json $sub     -Compress
    $idJson      = ConvertTo-Json $id      -Compress
    $thumbJson   = if ($thumbKey) { ConvertTo-Json $thumbKey -Compress } else { "null" }

    $entries.Add("  { id: $idJson, name: $nameJson, series: $seriesJson, sub: $subJson, data: `"$b64`", thumb: $thumbJson, writable: $writableJson }")
}

$seriesList = ($seriesSeen.Keys | Sort-Object | ForEach-Object { ConvertTo-Json $_ -Compress }) -join ', '

$catalog = @"
// ARCHIVO GENERADO AUTOMATICAMENTE por scripts/generate-catalog.ps1. No editar a mano.
// Fuente: carpeta data/ ($($binFiles.Count) dumps amiibo NTAG215 de 540 bytes).
export type Amiibo = {
  id: string;
  name: string;
  series: string;
  sub: string;
  /** Dump de 540 bytes (paginas 0-134) en base64. */
  data: string;
  /** Clave de miniatura en THUMBS, o null si no hay imagen. */
  thumb: string | null;
  /** false si el dump de origen no es un amiibo NTAG215 estandar escribible. */
  writable: boolean;
};

export const AMIIBOS: Amiibo[] = [
$($entries -join ",`n")
];

export const SERIES: string[] = [$seriesList];

export const AMIIBO_COUNT = AMIIBOS.length;
"@
Write-Utf8NoBom (Join-Path $SrcDataDir "catalog.ts") $catalog

# 6) thumbs.ts
$thumbLines = New-Object System.Collections.Generic.List[string]
foreach ($kv in $thumbByPath.GetEnumerator()) {
    $thumbLines.Add("  `"$($kv.Value)`": require(`"../../assets/amiibo-thumbs/$($kv.Value).png`")")
}
$thumbFile = @"
// ARCHIVO GENERADO AUTOMATICAMENTE. No editar a mano.
export const THUMBS: Record<string, number> = {
$($thumbLines -join ",`n")
};
"@
Write-Utf8NoBom (Join-Path $SrcDataDir "thumbs.ts") $thumbFile

Write-Host ""
Write-Host "Listo."
Write-Host "  Amiibo en catalogo : $($binFiles.Count)"
Write-Host "  Series             : $($seriesSeen.Count)"
Write-Host "  Miniaturas generadas: $thumbCount (asignadas a $matchedThumbs amiibo)"
Write-Host "  catalog.ts -> $(Join-Path $SrcDataDir 'catalog.ts')"
Write-Host "  thumbs.ts  -> $(Join-Path $SrcDataDir 'thumbs.ts')"
