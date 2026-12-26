# English Hub: maakt plaatjes van bladzijden uit pdf-bestanden, met de pdf-lezer die in Windows zit.
# Dit script wordt gestart door hulp/collectie-maken.js. Je hoeft het zelf nooit te starten.
#
# In de lijst staat op elke regel:  <pad van de pdf>|<bladzijde>|<pad van het plaatje>
param([string]$lijst, [int]$breed = 1140)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
[void][Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]

# Windows geeft het antwoord later terug. Met deze twee functies wachten we daarop.
$manieren = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$metAntwoord = ($manieren | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$zonderAntwoord = ($manieren | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Wacht-Antwoord($vraag, $soort) { $taak = $metAntwoord.MakeGenericMethod($soort).Invoke($null, @($vraag)); $taak.Wait(); $taak.Result }
function Wacht-Klaar($vraag) { $zonderAntwoord.Invoke($null, @($vraag)).Wait() }

$vorige = ''; $pdf = $null; $aantal = 0
foreach ($regel in (Get-Content $lijst -Encoding UTF8)) {
  if (-not $regel) { continue }
  $bron, $blad, $uit = $regel.Split('|')
  if ($bron -ne $vorige) {
    $bestand = Wacht-Antwoord ([Windows.Storage.StorageFile]::GetFileFromPathAsync($bron)) ([Windows.Storage.StorageFile])
    $pdf = Wacht-Antwoord ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($bestand)) ([Windows.Data.Pdf.PdfDocument])
    $vorige = $bron
  }
  $bladzijde = $pdf.GetPage([int]$blad - 1)
  $stroom = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $keuze = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $keuze.DestinationWidth = $breed
  $keuze.BitmapEncoderId = [Windows.Graphics.Imaging.BitmapEncoder]::JpegEncoderId
  Wacht-Klaar ($bladzijde.RenderToStreamAsync($stroom, $keuze))
  $lees = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stroom.GetInputStreamAt(0))
  $schrijf = [IO.File]::Create($uit)
  $lees.CopyTo($schrijf); $schrijf.Close(); $lees.Close(); $bladzijde.Dispose()
  $aantal++
}
"$aantal plaatjes gemaakt"
