# Pakai: python3 scripts/align.py rekaman/hasil-1.mp3 rekaman/elevenlabs-script-1.txt [hasil-2.mp3 script-2.txt ...]
# Untuk rekaman ElevenLabs yang mengabaikan <break>. Butuh numpy+scipy, `say` (suara Damayanti) dan afconvert (macOS).
# Forced alignment kasar: template TTS (say Damayanti) vs rekaman, DTW pada MFCC, lalu batas ditempel ke celah hening terdekat.
import sys, json, subprocess, os, re
import numpy as np
from scipy.io import wavfile
from scipy.fft import dct
SR, HOP, WIN = 16000, 320, 400
import tempfile
TMP = os.environ.get("ALIGN_TMP") or tempfile.mkdtemp(prefix="align-")
OUT = os.environ.get("ALIGN_OUT", "rekaman/cuts.json")

def wav16(src, dst):
    subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", src, dst], check=True)
    r, x = wavfile.read(dst); return x.astype(np.float32) / 32768

def mel_fb(n=26, nfft=512):
    hz = lambda m: 700 * (10 ** (m / 2595) - 1); mel = lambda h: 2595 * np.log10(1 + h / 700)
    pts = hz(np.linspace(mel(80), mel(7600), n + 2)); bins = np.floor((nfft + 1) * pts / SR).astype(int)
    fb = np.zeros((n, nfft // 2 + 1))
    for i in range(1, n + 1):
        a, b, c = bins[i - 1], bins[i], bins[i + 1]
        fb[i - 1, a:b] = (np.arange(a, b) - a) / max(1, b - a); fb[i - 1, b:c] = (c - np.arange(b, c)) / max(1, c - b)
    return fb
FB = mel_fb()
def mfcc(x):
    n = 1 + max(0, (len(x) - WIN) // HOP)
    idx = np.arange(WIN)[None, :] + HOP * np.arange(n)[:, None]
    fr = x[idx] * np.hamming(WIN)
    p = np.abs(np.fft.rfft(fr, 512)) ** 2
    e = np.log(p @ FB.T + 1e-8)
    c = dct(e, type=2, axis=1, norm="ortho")[:, 1:13]
    d = np.vstack([c[1:] - c[:-1], np.zeros((1, 12))])
    f = np.hstack([c, d])
    return (f - f.mean(0)) / (f.std(0) + 1e-6), np.log(p.sum(1) + 1e-8)

def dtw(A, B, band=0.25):
    # baris = rekaman (A), kolom = template (B); langkah (1,1),(1,2),(2,1)
    n, m = len(A), len(B)
    INF = 1e18
    D = np.full((n, m), INF, dtype=np.float64)
    P = np.zeros((n, m), dtype=np.int8)
    Bn = B / (np.linalg.norm(B, axis=1, keepdims=True) + 1e-9)
    for i in range(n):
        ctr = i * m / n; w = int(band * m) + 50
        lo, hi = max(0, int(ctr - w)), min(m, int(ctr + w))
        a = A[i] / (np.linalg.norm(A[i]) + 1e-9)
        c = 1 - Bn[lo:hi] @ a
        if i == 0:
            D[0, lo:hi] = np.where(np.arange(lo, hi) == 0, c, INF); continue
        j = np.arange(lo, hi)
        o1 = D[i - 1, j - 1] if lo > 0 else np.concatenate([[INF], D[i - 1, j[1:] - 1]])
        o2 = np.where(j >= 2, D[i - 1, np.maximum(j - 2, 0)], INF)
        o3 = D[i - 2, np.maximum(j - 1, 0)] if i >= 2 else np.full(len(j), INF)
        o3 = np.where(j >= 1, o3, INF)
        st = np.vstack([o1, o2 + c, o3 + c])
        k = st.argmin(0); D[i, lo:hi] = st[k, np.arange(len(j))] + c; P[i, lo:hi] = k
    # jalur balik
    i, j = n - 1, m - 1; path = {}
    while i > 0 and j > 0:
        path.setdefault(j, i)
        k = P[i, j]
        if k == 0: i, j = i - 1, j - 1
        elif k == 1: path.setdefault(j - 1, i); i, j = i - 1, j - 2
        else: i, j = i - 2, j - 1
    path.setdefault(0, 0)
    mp = np.zeros(m, dtype=int); last = 0
    for jj in range(m):
        if jj in path: last = path[jj]
        mp[jj] = last
    return mp

def gaps(logE):
    thr = np.percentile(logE, 95) - np.log(1 / 0.0004)  # ~ -34 dB dari puncak
    q = logE < thr; out = []; i = 0
    while i < len(q):
        if q[i]:
            j = i
            while j < len(q) and q[j]: j += 1
            if j - i >= 2: out.append((i, j))
            i = j
        else: i += 1
    return out

result = []
for k, (rec, script) in enumerate(zip(sys.argv[1::2], sys.argv[2::2])):
    lines = [re.sub(r'\s*<break[^>]*/>\s*', '', l).strip() for l in open(script) if l.strip()]
    tpl, bnd = [], []
    for n, t in enumerate(lines):
        aiff = f"{TMP}/t{k}_{n}.aiff"; wv = f"{TMP}/t{k}_{n}.wav"
        if not os.path.exists(wv):
            subprocess.run(["say", "-v", "Damayanti", "-r", "150", "-o", aiff, t], check=True)
            x = wav16(aiff, wv)
        else: x = wavfile.read(wv)[1].astype(np.float32) / 32768
        nz = np.where(np.abs(x) > 0.01)[0]; x = x[nz[0]:nz[-1]] if len(nz) else x
        tpl.append(x); bnd.append(sum(len(y) for y in tpl) // HOP)
    T, _ = mfcc(np.concatenate(tpl))
    xr = wav16(rec, f"{TMP}/rec{k}.wav")
    R, logE = mfcc(xr)
    mp = dtw(R, T)
    G = gaps(logE)
    cuts = []
    for b in bnd[:-1]:
        b = min(b, len(mp) - 1); fr = mp[b]
        # celah hening terdekat (tengah celah) dalam ±0,35 dtk
        best = min(G, key=lambda g: abs((g[0] + g[1]) / 2 - fr)) if G else None
        if best and abs((best[0] + best[1]) / 2 - fr) * HOP / SR < 0.35: cuts.append([best[0] * HOP / SR, best[1] * HOP / SR, "gap"])
        else: cuts.append([fr * HOP / SR, fr * HOP / SR, "dtw"])
    result.append({"file": rec, "n": len(lines), "cuts": cuts})
    print(f"bagian {k+1}: {len(lines)} kalimat, {sum(1 for c in cuts if c[2]=='dtw')} batas tanpa celah", file=sys.stderr)
json.dump(result, open(OUT, "w"), indent=1)
print(f"→ {OUT}. Lanjut: npm run voice -- split <mp3...> --tempo=1 --cuts={OUT}", file=sys.stderr)
