param(
    [string]$SdkRoot = "",
    [string]$JavaHome = "C:\Program Files\Android\Android Studio\jbr",
    [string]$BuildToolsVersion = "35.0.0",
    [int]$CompileSdk = 35
)

$ErrorActionPreference = "Stop"

function Assert-LastExit {
    param([string]$Step)
    if ($LASTEXITCODE -ne 0) {
        throw "$Step failed with exit code $LASTEXITCODE"
    }
}

$androidRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
if ([string]::IsNullOrWhiteSpace($SdkRoot)) {
    $SdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk"
}
$SdkRoot = [System.IO.Path]::GetFullPath($SdkRoot)

$buildDir = [System.IO.Path]::GetFullPath((Join-Path $androidRoot "build"))
if (-not $buildDir.StartsWith($androidRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Build path is outside android project: $buildDir"
}
if (Test-Path -LiteralPath $buildDir) {
    Remove-Item -LiteralPath $buildDir -Recurse -Force
}

$genDir = Join-Path $buildDir "generated"
$classesDir = Join-Path $buildDir "classes"
$dexDir = Join-Path $buildDir "dex"
$compiledResDir = Join-Path $buildDir "compiled-res"
$intermediatesDir = Join-Path $buildDir "intermediates"
$outputsDir = Join-Path $buildDir "outputs"
New-Item -ItemType Directory -Force -Path $genDir, $classesDir, $dexDir, $compiledResDir, $intermediatesDir, $outputsDir | Out-Null

$buildToolsDir = Join-Path $SdkRoot "build-tools\$BuildToolsVersion"
$platformJarSource = Join-Path $SdkRoot "platforms\android-$CompileSdk\android.jar"
$platformJar = Join-Path $intermediatesDir "android-$CompileSdk.jar"
$aapt2 = Join-Path $buildToolsDir "aapt2.exe"
$d8 = Join-Path $buildToolsDir "d8.bat"
$zipalign = Join-Path $buildToolsDir "zipalign.exe"
$apksigner = Join-Path $buildToolsDir "apksigner.bat"
$javac = Join-Path $JavaHome "bin\javac.exe"
$jar = Join-Path $JavaHome "bin\jar.exe"
$keytool = Join-Path $JavaHome "bin\keytool.exe"

$requiredFiles = @($platformJarSource, $aapt2, $d8, $zipalign, $apksigner, $javac, $jar, $keytool)
foreach ($file in $requiredFiles) {
    if (-not (Test-Path -LiteralPath $file)) {
        throw "Required build tool not found: $file"
    }
}

$env:JAVA_HOME = $JavaHome
$env:PATH = (Join-Path $JavaHome "bin") + ";" + $env:PATH

Copy-Item -LiteralPath $platformJarSource -Destination $platformJar -Force

$manifest = Join-Path $androidRoot "AndroidManifest.xml"
$resDir = Join-Path $androidRoot "res"
$srcDir = Join-Path $androidRoot "src"
$unsignedApk = Join-Path $intermediatesDir "FlowerRover-unsigned.apk"
$apkWithDex = Join-Path $intermediatesDir "FlowerRover-with-dex.apk"
$alignedApk = Join-Path $intermediatesDir "FlowerRover-aligned.apk"
$finalApk = Join-Path $outputsDir "FlowerRover-debug.apk"
$keystore = Join-Path $buildDir "flower-rover-debug.keystore"

& $aapt2 compile --dir $resDir -o $compiledResDir
Assert-LastExit "aapt2 compile"
$compiledResources = @(Get-ChildItem -Path $compiledResDir -Recurse -Filter "*.flat" | ForEach-Object { $_.FullName })

& $aapt2 link `
    -o $unsignedApk `
    -I $platformJar `
    --manifest $manifest `
    --java $genDir `
    --min-sdk-version 23 `
    --target-sdk-version $CompileSdk `
    --version-code 1 `
    --version-name "1.0" `
    $compiledResources
Assert-LastExit "aapt2 link"

$javaFiles = @(Get-ChildItem -Path $srcDir -Recurse -Filter "*.java" | ForEach-Object { $_.FullName })
& $javac -encoding UTF-8 --release 8 -classpath $platformJar -d $classesDir $javaFiles
Assert-LastExit "javac"

$classFiles = @(Get-ChildItem -Path $classesDir -Recurse -Filter "*.class" | ForEach-Object { $_.FullName })
& $d8 --min-api 23 --lib $platformJar --output $dexDir $classFiles
Assert-LastExit "d8"

Copy-Item -LiteralPath $unsignedApk -Destination $apkWithDex -Force
& $jar uf $apkWithDex -C $dexDir classes.dex
Assert-LastExit "jar update"

& $zipalign -f -p 4 $apkWithDex $alignedApk
Assert-LastExit "zipalign"

& $keytool -genkeypair `
    -keystore $keystore `
    -storepass android `
    -keypass android `
    -alias flowerrover `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -dname "CN=Flower Rover, OU=Agro AI, O=Agro AI, L=Tashkent, S=Tashkent, C=UZ" | Out-Null
Assert-LastExit "keytool"

& $apksigner sign `
    --ks $keystore `
    --ks-key-alias flowerrover `
    --ks-pass pass:android `
    --key-pass pass:android `
    --out $finalApk `
    $alignedApk
Assert-LastExit "apksigner sign"

& $apksigner verify --verbose $finalApk
Assert-LastExit "apksigner verify"

Write-Output "APK=$finalApk"
