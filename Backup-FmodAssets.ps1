# Зеркало исходников FMOD на второй носитель.
# Прогоняй после каждой добавки новых звуков или перед крупной чисткой диска.
#
#   Запуск (PowerShell):  .\Backup-FmodAssets.ps1
#
# Что делает: зеркалит Audio_FMOD/they will desend/Assets на $BackupRoot
# (robocopy /MIR — точная копия: новые файлы копируются, пропавшие в источнике
# отмечаются). Перед запуском печатает сводку, после — итог robocopy.

param(
    # Куда зеркалим. По умолчанию D:\TWD_FmodAssetsBackup — поменяй на свой диск/облако.
    [string]$BackupRoot = "D:\TWD_FmodAssetsBackup"
)

$ErrorActionPreference = "Stop"

# Источник — исходники FMOD-проекта (wav-файлы, которые git не хранит).
$Source = "F:\g\they will desend\Audio_FMOD\they will desend\Assets"

if (-not (Test-Path $Source)) {
    Write-Host "ИСТОЧНИК НЕ НАЙДЕН: $Source" -ForegroundColor Red
    exit 1
}

# Проверка цели: если зеркало уже есть и источник выглядит пустым/подозрительно
# маленьким — не молчим. Именно так не повторить историю с пропавшими файлами:
# /MIR удалит из бэкапа то, чего нет в источнике.
$srcCount = (Get-ChildItem $Source -Recurse -File | Measure-Object).Count
$srcSize  = [math]::Round(((Get-ChildItem $Source -Recurse -File | Measure-Object Length -Sum).Sum) / 1MB)

Write-Host "Источник: $Source"
Write-Host "  файлов: $srcCount, размер: $srcSize МБ"

if ($srcCount -lt 100) {
    Write-Host "ВНИМАНИЕ: в источнике меньше 100 файлов ($srcCount)." -ForegroundColor Yellow
    Write-Host "Если это не плановое удаление — сначала разберись, потом запускай зеркало:" -ForegroundColor Yellow
    Write-Host "robocopy /MIR сотрёт из бэкапа файлы, которых нет в источнике." -ForegroundColor Yellow
    $answer = Read-Host "Продолжать? (y/N)"
    if ($answer -ne "y" -and $answer -ne "Y") { exit 0 }
}

New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null

Write-Host ""
Write-Host "Зеркалим в: $BackupRoot"
Write-Host ""

# /MIR  — точное зеркало (копирует новое, удаляет отсутствующее в источнике)
# /R:1 /W:1 — не виснуть на занятых файлах
# /MT:8 — многопоточно
# /NFL /NDL — без списка каждого файла (итог и ошибки останутся)
robocopy $Source $BackupRoot /MIR /R:1 /W:1 /MT:8 /NFL /NDL

$code = $LASTEXITCODE
if ($code -ge 8) {
    Write-Host "ОШИБКИ при копировании (код $code) — смотри вывод robocopy выше." -ForegroundColor Red
    exit 1
}

$bakCount = (Get-ChildItem $BackupRoot -Recurse -File | Measure-Object).Count
Write-Host ""
Write-Host "Готово. Зеркало: $BackupRoot — файлов: $bakCount" -ForegroundColor Green
