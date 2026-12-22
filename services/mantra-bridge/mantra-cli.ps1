param (
    [string]$Action = "status",
    [int]$Timeout = 10000,
    [string]$Label = "",
    [string]$TargetId = ""
)

$ErrorActionPreference = "Stop"

function Send-JsonResult($data) {
    Write-Output "__MANTRA_JSON_START__"
    Write-Output (ConvertTo-Json -Compress $data)
    Write-Output "__MANTRA_JSON_END__"
    exit 0
}

$sdkDll = "C:\Program Files\Mantra\MFS100\Driver\MFS100Test\MANTRA.MFS100.dll"
$sdkDir = [System.IO.Path]::GetDirectoryName($sdkDll)

if (-not (Test-Path $sdkDll)) {
    Send-JsonResult @{
        success = $false
        connected = $false
        error = "Mantra SDK DLL not found at: $sdkDll"
    }
}

# Ensure native DLLs (MFS100Dll.dll, iengine_ansi_iso.dll) can be located by Windows loader
if ($env:PATH -notlike "*$sdkDir*") {
    $env:PATH = "$sdkDir;" + $env:PATH
}
Set-Location $sdkDir

try {
    $asm = [System.Reflection.Assembly]::LoadFile($sdkDll)
    $mfs = New-Object MANTRA.MFS100
    $sdkVersion = $mfs.GetSDKVersion()
    $isConnected = $mfs.IsConnected()

    if ($Action -eq "status" -or $Action -eq "info") {
        $devInfo = $null
        $initCode = -1

        if ($isConnected) {
            $initCode = $mfs.Init()
            if ($initCode -eq 0) {
                $rawInfo = $mfs.GetDeviceInfo()
                $devInfo = @{
                    serialNo = $rawInfo.SerialNo
                    make = $rawInfo.Make
                    model = $rawInfo.Model
                    width = $rawInfo.Width
                    height = $rawInfo.Height
                }
                [void]$mfs.Uninit()
            }
        }

        Send-JsonResult @{
            success = $true
            connected = $isConnected
            sdkVersion = $sdkVersion
            deviceInfo = $devInfo
            initCode = $initCode
            statusMessage = if ($isConnected) { "Scanner connected and operational" } else { "Scanner is unplugged or offline" }
        }
    }

    $galleryFile = Join-Path $PSScriptRoot "fingerprint_gallery.json"

    function Get-Gallery {
        if (Test-Path $galleryFile) {
            try {
                $content = Get-Content $galleryFile -Raw
                if ($content -and $content.Trim() -ne "") {
                    $parsed = ConvertFrom-Json $content
                    if ($parsed -is [System.Array]) { return ,$parsed }
                    elseif ($parsed) { return ,@($parsed) }
                }
            } catch {}
        }
        return ,@()
    }

    function Save-Gallery($items) {
        $json = ConvertTo-Json -Depth 5 -Compress @($items)
        [System.IO.File]::WriteAllText($galleryFile, $json)
    }

    if ($Action -eq "list-gallery") {
        $gallery = Get-Gallery
        $safeList = @($gallery | ForEach-Object {
            @{
                id = $_.id
                label = $_.label
                quality = $_.quality
                nfiq = $_.nfiq
                enrolledAt = $_.enrolledAt
            }
        })
        Send-JsonResult @{
            success = $true
            gallery = $safeList
        }
    }

    if ($Action -eq "delete-gallery") {
        $gallery = Get-Gallery
        $filtered = @($gallery | Where-Object { $_.id -ne $TargetId })
        Save-Gallery $filtered
        $safeList = @($filtered | ForEach-Object {
            @{
                id = $_.id
                label = $_.label
                quality = $_.quality
                nfiq = $_.nfiq
                enrolledAt = $_.enrolledAt
            }
        })
        Send-JsonResult @{
            success = $true
            message = "Removed fingerprint credential"
            gallery = $safeList
        }
    }

    if ($Action -eq "capture" -or $Action -eq "verify" -or $Action -eq "enroll") {
        if (-not $isConnected) {
            Send-JsonResult @{
                success = $false
                connected = $false
                error = "Scanner is not physically connected."
            }
        }

        $initCode = $mfs.Init()
        if ($initCode -ne 0) {
            $errText = $mfs.GetErrorMsg($initCode)
            Send-JsonResult @{
                success = $false
                connected = $false
                error = "SDK Init failed: $errText ($initCode)"
            }
        }

        $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
        $fingerData = New-Object MANTRA.FingerData
        
        # AutoCapture(FingerData&, Timeout, ShowPreview, DetectFinger)
        $captureCode = $mfs.AutoCapture([ref]$fingerData, $Timeout, $false, $true)
        $stopwatch.Stop()

        if ($captureCode -eq 0) {
            $quality = [int]$fingerData.Quality
            $nfiq = [int]$fingerData.Nfiq
            $probeBytes = $fingerData.ISOTemplate

            $gallery = Get-Gallery

            if ($Action -eq "enroll" -or $gallery.Count -eq 0) {
                # ENROLL MODE: Add to gallery
                $newId = "fp_" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                $enrollLabel = if ($Label -and $Label.Trim() -ne "") { $Label.Trim() } else { "Authorized Personnel #" + ($gallery.Count + 1) }
                $templateB64 = [Convert]::ToBase64String($probeBytes)

                $newEntry = @{
                    id = $newId
                    label = $enrollLabel
                    templateBase64 = $templateB64
                    quality = $quality
                    nfiq = $nfiq
                    enrolledAt = (Get-Date).ToUniversalTime().ToString("o")
                }

                $updatedGallery = @($gallery) + @($newEntry)
                Save-Gallery $updatedGallery

                [void]$mfs.Uninit()
                $fingerData = $null
                [System.GC]::Collect()

                Send-JsonResult @{
                    success = $true
                    enrolled = $true
                    matched = $true
                    authStatus = "enrolled"
                    matchedPerson = $enrollLabel
                    enrolledId = $newId
                    matchScore = 100
                    quality = $quality
                    nfiq = $nfiq
                    durationMs = $stopwatch.ElapsedMilliseconds
                    message = "Authorized Biometric Profile '$enrollLabel' enrolled successfully. (Quality: $quality%, NFIQ: $nfiq)"
                }
            } else {
                # VERIFY MODE: Match against all enrolled templates in gallery
                $bestScore = 0
                $matchedPerson = $null
                $isMatched = $false

                foreach ($item in $gallery) {
                    if ($item.templateBase64) {
                        try {
                            $galleryBytes = [Convert]::FromBase64String($item.templateBase64)
                            $score = 0
                            $mCode = $mfs.MatchISO($probeBytes, $galleryBytes, [ref]$score)
                            if ($mCode -eq 0 -and $score -ge 1400) {
                                $isMatched = $true
                                $matchedPerson = $item.label
                                $bestScore = $score
                                break
                            } elseif ($score -gt $bestScore) {
                                $bestScore = $score
                            }
                        } catch {}
                    }
                }

                [void]$mfs.Uninit()
                $fingerData = $null
                [System.GC]::Collect()

                if ($isMatched) {
                    Send-JsonResult @{
                        success = $true
                        matched = $true
                        authStatus = "authorized"
                        matchedPerson = $matchedPerson
                        matchScore = $bestScore
                        quality = $quality
                        nfiq = $nfiq
                        durationMs = $stopwatch.ElapsedMilliseconds
                        message = "Physical Access Granted: $matchedPerson verified! (Match Score: $bestScore, Quality: $quality%, NFIQ: $nfiq). Turnstile unlocked."
                    }
                } else {
                    Send-JsonResult @{
                        success = $true
                        matched = $false
                        authStatus = "unauthorized"
                        matchedPerson = $null
                        matchScore = $bestScore
                        quality = $quality
                        nfiq = $nfiq
                        durationMs = $stopwatch.ElapsedMilliseconds
                        message = "Physical Access Denied: Unrecognized biometric identity. Template mismatch at Server Room Turnstile (Best Score: $bestScore, Quality: $quality%, NFIQ: $nfiq)"
                    }
                }
            }
        } else {
            $errText = $mfs.GetErrorMsg($captureCode)
            [void]$mfs.Uninit()
            $fingerData = $null
            [System.GC]::Collect()

            Send-JsonResult @{
                success = $false
                matched = $false
                authStatus = "error"
                matchScore = 0
                quality = 0
                nfiq = 0
                durationMs = $stopwatch.ElapsedMilliseconds
                error = "Capture failed: $errText (code $captureCode)"
            }
        }
    }

    Send-JsonResult @{
        success = $false
        error = "Unknown action: $Action"
    }

} catch {
    Send-JsonResult @{
        success = $false
        error = $_.Exception.Message
    }
}
