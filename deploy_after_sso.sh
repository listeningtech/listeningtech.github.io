#!/usr/bin/env bash
set -euo pipefail

GH=/home/rrame12/anaconda3/envs/all/bin/gh
GIT=/home/rrame12/anaconda3/envs/all/bin/git
REPO=listeningtech/listeningtech.github.io

if ! "$GH" repo view "$REPO" >/dev/null 2>&1; then
  "$GH" repo create "$REPO" \
    --public \
    --description "LDWT listening examples and paper demo page" \
    --clone=false
fi

"$GIT" push -u origin main

echo
echo "Published site:"
echo "https://listeningtech.github.io/ldwt/"
echo
echo "GitHub Pages may take a few minutes to become visible after the first push."
