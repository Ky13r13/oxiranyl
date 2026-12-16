#!/bin/bash
# Run from repository root, with the app bundle as argument. No runtime installs.
set -euo pipefail
bundle=$1
cache=build/library
dest="$bundle/Contents/Resources/library"
mkdir -p "$cache" "$dest/chemflow/web" "$dest/chemflow/library"
fetch() {
    local url=$1 path="$cache/$2" sha=$3
    if [[ ! -f "$path" ]]; then
        curl -fsSL --proto '=https' --retry 3 "$url" -o "$path.download"
        echo "$sha  $path.download" | shasum -a 256 -c -
        mv "$path.download" "$path"
    fi
    echo "$sha  $path" | shasum -a 256 -c -
}
fetch 'https://registry.npmjs.org/3dmol/-/3dmol-3.0.0.tgz' viewer.tgz d1b5e401c24d97816c5d2d7b381b735ed5ada38cc1aae5a6e836a0d707ac953c
fetch 'https://files.pythonhosted.org/packages/51/e9/3a7820be2bb0fe53b6bc9c3be26d3d1158004e4c3ab953aa6840b955b1e9/truststore-0.10.5-py3-none-any.whl' trust.zip 9aaaedaefaf06d8b206278cf8b5012bc897f485a874503501e12d776df78951c
fetch 'https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.12.16%2B20261215-aarch64-apple-darwin-install_only_stripped.tar.gz' runtime.tgz 608715a9847420a9928bdf8d2fb8138b85fdd688880a5f957c25513160597255
tar -xOf "$cache/viewer.tgz" package/build/3Dmol-min.js > "$dest/chemflow/web/3Dmol-min.js"
tar -xOf "$cache/viewer.tgz" package/LICENSE > "$dest/3Dmol-LICENSE.txt"
unzip -qo "$cache/trust.zip" -d "$dest"
tar -xzf "$cache/runtime.tgz" -C "$dest" python
cp native/macos/library_boot.py "$dest/"
cp chemflow/__init__.py "$dest/chemflow/"
cp chemflow/library/*.py "$dest/chemflow/library/"
cp chemflow/web/library.{html,js,css} "$dest/chemflow/web/"
xcrun swiftc -target arm64-apple-macosx14.0 -O native/macos/library.swift -o "$bundle/Contents/MacOS/LibraryWindow"
codesign --force --sign - --timestamp=none "$bundle/Contents/MacOS/LibraryWindow"
