# scripts/generate_keys.ps1
# Generate RS256 RSA Keypair for AERO_SOA JWT Authentication

$keysDir = Join-Path $PSScriptRoot "..\.keys"
if (-not (Test-Path $keysDir)) {
    New-Item -ItemType Directory -Path $keysDir | Out-Null
}

$privateKeyPath = Join-Path $keysDir "jwt_rs256.key"
$publicKeyPath = Join-Path $keysDir "jwt_rs256.key.pub"

if ((Test-Path $privateKeyPath) -and (Test-Path $publicKeyPath)) {
    Write-Host "RSA Keypair already exists in .keys/ (Skipping generation)." -ForegroundColor Yellow
    exit 0
}

Write-Host "Generating RS256 2048-bit RSA keypair using Python cryptography..." -ForegroundColor Cyan

$pythonExe = Join-Path $PSScriptRoot "..\.venv\Scripts\python.exe"
if (-not (Test-Path $pythonExe)) {
    $pythonExe = "python"
}

& $pythonExe -c @"
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization

private_key = rsa.generate_private_key(
    public_exponent=65537,
    key_size=2048,
)

with open(r'$privateKeyPath', 'wb') as f:
    f.write(private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ))

public_key = private_key.public_key()
with open(r'$publicKeyPath', 'wb') as f:
    f.write(public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ))

print('Keypair successfully generated!')
"@

Write-Host "Private Key: $privateKeyPath" -ForegroundColor Green
Write-Host "Public Key:  $publicKeyPath" -ForegroundColor Green
