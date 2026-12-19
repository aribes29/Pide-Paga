param([Parameter(Mandatory = $true)][string]$ImagePath, [string]$OutputPath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$ocrType = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapTransform,Windows.Graphics.Imaging,ContentType=WindowsRuntime]

$asyncTaskMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and
    $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Receive-WindowsRuntimeResult($Operation, [type]$ResultType) {
    $task = $asyncTaskMethod.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

$engine = $null
$spanish = [Windows.Globalization.Language]::new('es-ES')
if ($ocrType::IsLanguageSupported($spanish)) {
    $engine = $ocrType::TryCreateFromLanguage($spanish)
}
if ($null -eq $engine) { $engine = $ocrType::TryCreateFromUserProfileLanguages() }
if ($null -eq $engine) { throw 'No hay un idioma de OCR instalado en Windows.' }

$source = Receive-WindowsRuntimeResult ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])
$stream = Receive-WindowsRuntimeResult ($source.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
$bitmap = $null
try {
    $decoder = Receive-WindowsRuntimeResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $transform = [Windows.Graphics.Imaging.BitmapTransform]::new()
    $width = $decoder.OrientedPixelWidth
    $height = $decoder.OrientedPixelHeight
    if ($width * [double]$height -gt 60000000) { throw 'La imagen tiene demasiados píxeles.' }
    $scale = [Math]::Min(1.0, $ocrType::MaxImageDimension / [double][Math]::Max($width, $height))
    if ($scale -lt 1) {
        $transform.ScaledWidth = [uint32][Math]::Max(1, [Math]::Floor($width * $scale))
        $transform.ScaledHeight = [uint32][Math]::Max(1, [Math]::Floor($height * $scale))
    }
    $decode = $decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
        [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore, $transform,
        [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation,
        [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)
    $bitmap = Receive-WindowsRuntimeResult $decode ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Receive-WindowsRuntimeResult ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $englishClues = [regex]::Matches($result.Text, '\b(?:about us|good food|appetizers|main courses|desserts|beverages|served with)\b', 'IgnoreCase').Count
    $spanishClues = [regex]::Matches($result.Text, '\b(?:sobre nosotros|entrantes|platos principales|postres|bebidas|servido con)\b', 'IgnoreCase').Count
    if ($englishClues -ge 2 -and $englishClues -gt $spanishClues -and $engine.RecognizerLanguage.LanguageTag -notlike 'en-*') {
        $english = $ocrType::AvailableRecognizerLanguages | Where-Object LanguageTag -Like 'en-*' | Select-Object -First 1
        if ($english) {
            $englishEngine = $ocrType::TryCreateFromLanguage($english)
            if ($englishEngine) {
                $englishResult = Receive-WindowsRuntimeResult ($englishEngine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
                if ($englishResult.Text.Length -ge $result.Text.Length * 0.8) { $result = $englishResult }
            }
        }
    }
    $lines = @($result.Lines | ForEach-Object {
        $words = @($_.Words | ForEach-Object {
            $bounds = $_.BoundingRect
            @{ text = $_.Text; x = $bounds.X; y = $bounds.Y; width = $bounds.Width; height = $bounds.Height }
        })
        @{ text = $_.Text; words = $words }
    })
    $json = ConvertTo-Json -InputObject @{ lineas = $lines; ancho = $bitmap.PixelWidth; alto = $bitmap.PixelHeight } -Depth 7 -Compress
    if ($OutputPath) {
        [IO.File]::WriteAllText($OutputPath, $json, [Console]::OutputEncoding)
    } else {
        $json
    }
} finally {
    if ($null -ne $bitmap) { $bitmap.Dispose() }
    $stream.Dispose()
}
