#!/usr/bin/env bash
# Render ulang SFX HMI dari earshot (MIT, https://github.com/Leonxlnx/earshot) ke public/sfx/<cue>.m4a.
# Butuh: pip install "earshot @ git+https://github.com/Leonxlnx/earshot"  (CPU, tanpa model) dan afconvert (macOS).
# Pakai: EARSHOT=/path/ke/earshot scripts/sfx.sh   — nama cue harus sama dengan kunci CUES di src/audio/sfx.ts.
set -euo pipefail
EARSHOT="${EARSHOT:-earshot}"; OUT="public/sfx"; TMP="$(mktemp -d)"; mkdir -p "$OUT"
while read -r cue id; do
  [ -z "$cue" ] && continue
  "$EARSHOT" make "$id" --sound "$id" --lufs -20 -o "$TMP/$cue.wav" | head -1
  afconvert -f m4af -d aac -b 96000 "$TMP/$cue.wav" "$OUT/$cue.m4a"
done <<'LIST'
boot startup/rise
task notify/lift
moving whoosh/soft
rotating whoosh/sweep
arrived success/triad
waiting notify/single
collected success/rise
notCollected notify/pair
stuck warning/pulse
lowBattery delete/drop
sleeping close/drop
error error/double
estop timer/done
call phone/ring
send send/lift
presentDone success/done
pickupConfirm success/fifth
scanOk success/click
scanFail error/fall
tap tap/tone
boop pop/mouth
love like/twinkle
dizzy jump/spring
wake jump/soft
pillPick shaker/tick
pour water/pour
swallow thump/soft
chew step/gravel
fizz bottle/open
drop drip/drop
puff spray_can/spray
rub hands/rub
cardIn whoosh/soft
LIST
rm -rf "$TMP"
