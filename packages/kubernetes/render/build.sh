#!/bin/sh
# Builds ../vendor again: Helm and Kustomize for a page, Go's own script to start them, and all their licences.
# It needs Go. Run it after a change of main.go, or after a new version in go.mod.
set -e
cd "$(dirname "$0")"
export GOOS=js GOARCH=wasm
go build -trimpath -ldflags='-s -w' -o ../vendor/render.wasm .
gzip -9 -n -f ../vendor/render.wasm
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../vendor/wasm_exec.js
{
  printf 'Go %s\n\n' "$(go env GOVERSION)"; cat "$(go env GOROOT)/LICENSE"
  go list -deps -f '{{with .Module}}{{if not .Main}}{{.Path}} {{.Version}} {{.Dir}}{{end}}{{end}}' . | sort -u | while read -r name version dir; do
    found=$(ls "$dir" | grep -iE '^(licen[cs]e|copying|notice)' || true)
    [ -n "$found" ] || { echo "$name has no licence file" >&2; exit 1; }
    printf '\n%s\n%s %s\n\n' '--------------------------------------------------------------------------------' "$name" "$version"
    for f in $found; do cat "$dir/$f"; echo; done
  done
} > ../vendor/render.LICENSE
