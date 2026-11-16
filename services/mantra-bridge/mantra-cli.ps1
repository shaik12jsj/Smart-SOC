param (
    [string]$Action = "status",
    [int]$Timeout = 10000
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

    if ($Action -eq "capture") {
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
        [void]$mfs.Uninit()

        if ($captureCode -eq 0) {
            # Extract ONLY safe numeric metadata
            $quality = [int]$fingerData.Quality
            $nfiq = [int]$fingerData.Nfiq

            # PURGE BIOMETRIC BUFFERS FROM MEMORY IMMEDIATELY
            $fingerData = $null
            [System.GC]::Collect()

            Send-JsonResult @{
                success = $true
                quality = $quality
                nfiq = $nfiq
                durationMs = $stopwatch.ElapsedMilliseconds
                message = "Fingerprint scanned successfully. Quality: $quality, NFIQ: $nfiq"
            }
        } else {
            $errText = $mfs.GetErrorMsg($captureCode)
            $fingerData = $null
            [System.GC]::Collect()

            Send-JsonResult @{
                success = $false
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
