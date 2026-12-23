#!/bin/bash
# One-time setup for sending Mana Ooru to Google Play from GitHub. The owner runs it in Google Cloud Shell
# (https://shell.cloud.google.com). Steps: docs/PLAY_SETUP.md. Safe to run again: it keeps what exists.
#
# It makes two things:
#   1. the upload key that signs the app
#   2. a Google helper account that only this repository's main branch can use, without any stored Google key
# and puts the three values for GitHub in one file, which it downloads. It prints no secret.
set -euo pipefail
umask 077

REPO_ID=1469806647 # rajuerladinny/Mypattikonda; the number stays the same if the repository is renamed
DIR="${MANA_DIR:-$HOME/mana-ooru-play}"
KEY="$DIR/upload.keystore"; PASS="$DIR/password.txt"; OUT="$DIR/mana-ooru-github-secrets.txt"
mkdir -p "$DIR"
step() { echo; echo "== $*"; }
again() { local i; for i in 1 2 3 4 5 6; do "$@" && return 0; echo "   Google is still getting ready, trying again..."; sleep "${WAIT:-10}"; done; echo "Stopped at: $1 $2 $3. Run the script again."; return 1; }

step "1 of 3: the upload key"
if [ -s "$KEY" ] && [ -s "$PASS" ]; then echo "Already made, keeping it."; else
  rm -f "$KEY"
  openssl rand -hex 20 | tr -d '\n' > "$PASS"
  keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -alias mana-ooru -keyalg RSA -keysize 4096 -validity 10950 \
    -dname "CN=Mana Ooru" -storepass:file "$PASS" 2>/dev/null
  echo "Made."
fi

step "2 of 3: the Google helper account"
[ -s "$DIR/project.txt" ] || echo "mana-ooru-play-$(openssl rand -hex 3)" > "$DIR/project.txt"
P=$(cat "$DIR/project.txt"); G=(--project "$P" --quiet)
gcloud projects describe "$P" >/dev/null 2>&1 || gcloud projects create "$P" --name "Mana Ooru Play" --quiet
again gcloud services enable androidpublisher.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com "${G[@]}"
MAIL="play-upload@$P.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$MAIL" "${G[@]}" >/dev/null 2>&1 ||
  again gcloud iam service-accounts create play-upload --display-name "Sends Mana Ooru to Google Play" "${G[@]}"
gcloud iam workload-identity-pools describe github --location global "${G[@]}" >/dev/null 2>&1 ||
  again gcloud iam workload-identity-pools create github --location global --display-name GitHub "${G[@]}"
gcloud iam workload-identity-pools providers describe main --workload-identity-pool github --location global "${G[@]}" >/dev/null 2>&1 ||
  again gcloud iam workload-identity-pools providers create-oidc main --workload-identity-pool github --location global \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
    --attribute-condition "assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/main'" "${G[@]}"
N=$(gcloud projects describe "$P" --format 'value(projectNumber)')
POOL="projects/$N/locations/global/workloadIdentityPools/github"
again gcloud iam service-accounts add-iam-policy-binding "$MAIL" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/$POOL/attribute.repository_id/$REPO_ID" "${G[@]}" >/dev/null
echo "Ready."

step "3 of 3: the file for GitHub"
{
  echo "Mana Ooru: three secrets for GitHub. Keep this file in your password manager. Never send it to anyone or paste it in a chat."
  echo; echo "Name:  MANA_SIGNING_KEYSTORE_BASE64"; echo "Value (one long line):"; base64 -w0 "$KEY"; echo
  echo; echo "Name:  MANA_SIGNING_PASSWORD"; echo "Value:"; cat "$PASS"; echo
  echo; echo "Name:  PLAY_ACCESS"; echo "Value:"; echo "$POOL/providers/main $MAIL"
} > "$OUT"
cloudshell download "$OUT" || echo "Could not start the download. The file is $OUT"
echo
echo "Done. Your browser is downloading mana-ooru-github-secrets.txt."
echo "In Play Console, Users and permissions, invite this address (it is not a secret):"
echo "  $MAIL"
