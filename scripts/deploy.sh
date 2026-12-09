#!/bin/bash
set -e
cd /tmp/dp
N=$(( $(grep -o '?v=[0-9]*' index.html | head -1 | sed 's/?v=//') + 1 ))
sed -i "s/?v=[0-9]*/?v=$N/g" index.html
sed -i "s/window.DIP_VER=[0-9]*/window.DIP_VER=$N/" index.html
sed -i "s/assets\/bank\.js?v=[0-9]*/assets\/bank.js?v=$N/g; s/assets\/pdfs\//assets\/pdfs\//g" assets/app.js 2>/dev/null || true
git add -A
git commit -qm "v$N"
T=$(cat /home/sandbox/.vault/github-token-pdf-studio-2be59f/password)
git push -q "https://x-access-token:$T@github.com/Mohamedhamoda68/doctor-physics.git" main:main
echo "deployed v$N"
