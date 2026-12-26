"""Read-only PCM16 WAV beat-grid analysis. Python 3, standard library only."""
import argparse, array, json, math, statistics, wave
from pathlib import Path

def analyze(path):
    with wave.open(str(path), "rb") as w:
        sr, ch, n = w.getframerate(), w.getnchannels(), w.getnframes()
        if w.getsampwidth() != 2:
            raise ValueError("Expected PCM16 WAV")
        pcm = array.array("h", w.readframes(n))
    # 10 ms energy envelopes, low-pass and broadband transient channels.
    hop = round(sr / 100)
    dt = hop / sr
    stride = max(1, sr // 8000)
    low = 0.0
    alpha = 1 - math.exp(-2 * math.pi * 150 * stride / sr)
    lows, highs = [], []
    for i in range(0, n-hop+1, hop):
        a = b = 0.0
        for j in range(i, i+hop, stride):
            v = sum(pcm[j*ch+k] for k in range(ch))/ch/32768
            low += alpha*(v-low)
            a += low*low
            b += (v-low)**2
        lows.append(math.log1p(10000*a*stride/hop))
        highs.append(math.log1p(10000*b*stride/hop))
    def onset(x):
        return [0,0]+[max(0,x[i]-x[i-2]) for i in range(2,len(x))]
    a,b = onset(lows),onset(highs)
    sa,sb = statistics.mean(a) or 1,statistics.mean(b) or 1
    env = [min(15, x/sa)*0.7+min(15,y/sb)*0.3 for x,y in zip(a,b)]
    mean = statistics.mean(env)
    z = [x-mean for x in env]
    norm = sum(x*x for x in z) or 1
    corr = {k:sum(x*y for x,y in zip(z,z[k:]))/norm for k in range(30,201)}
    # Peaks from the autocorrelation, then fine beat-grid fit.
    peaks = sorted((k for k in range(33,101) if corr[k]>=corr[k-1] and corr[k]>=corr[k+1]),key=lambda k:corr[k]+0.4*corr.get(2*k,0),reverse=True)[:7]
    events = [(i*dt, v) for i,v in enumerate(env) if 0<i<len(env)-1 and v>=env[i-1] and v>env[i+1] and v>2]
    def fit(bpm):
        omega = math.tau*bpm/60
        re = sum(v*math.cos(t*omega) for t,v in events)
        im = sum(v*math.sin(t*omega) for t,v in events)
        return math.hypot(re,im)/(sum(v for _,v in events) or 1), (math.atan2(im,re)%math.tau)/omega
    candidates = []
    for lag in peaks:
        initial = 60/(lag*dt)
        options = [initial+i*.02 for i in range(-60,61)]
        bpm = max(options,key=lambda b:fit(b)[0])
        score, phase = fit(bpm)
        if any(abs(c["bpm"]-bpm)<.3 for c in candidates): continue
        period=60/bpm
        near = [(t,v) for t,v in events if t<12 and abs((t-phase+period/2)%period-period/2)<.06]
        candidates.append(dict(bpm=round(bpm,3),phase_s=round(phase,4),coherence=round(score,4),
            autocorrelation=round(corr[lag],4),early_grid_onsets_s=[round(t,3) for t,v in near[:20]]))
    candidates.sort(key=lambda c:c["coherence"],reverse=True)
    # Check the 70.5 family in the intended 32-bar window and separate time slices.
    def local_fit(lo,hi,bpm):
        es=[(t,v) for t,v in events if lo<=t<hi]
        omega=math.tau*bpm/60
        re=sum(v*math.cos(t*omega) for t,v in es)
        im=sum(v*math.sin(t*omega) for t,v in es)
        return math.hypot(re,im)/(sum(v for t,v in es) or 1),(math.atan2(im,re)%math.tau)/omega
    checks=[]
    for lo,hi in [(0,110),(0,27),(27,54),(54,82),(82,110),(110,181)]:
        for baseline in (70.5,141.0):
            bpm=max([baseline+i*.005 for i in range(-80,81)],key=lambda b:local_fit(lo,hi,b)[0])
            score,phase=local_fit(lo,hi,bpm)
            fixed_score,fixed_phase=local_fit(lo,hi,baseline)
            checks.append(dict(window_s=[lo,hi],bpm=round(bpm,3),phase_s=round(phase,4),coherence=round(score,4),fixed_bpm=baseline,fixed_phase_s=round(fixed_phase,4),fixed_coherence=round(fixed_score,4)))
    return dict(file=path.name,duration_s=n/sr,sample_rate=sr,channels=ch,analysis_resolution_s=dt,
        candidates=candidates, window_checks=checks, note="Phase is an onset-grid candidate modulo one beat, not verified musical downbeat. Half/double tempo can both fit; ear-check required.")

if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("wav",nargs="?",type=Path)
    p.add_argument("--output",type=Path)
    args=p.parse_args()
    files=list((Path.home()/"Downloads").glob("*JXCTl_GSGsw*.wav")) if args.wav is None else [args.wav]
    if len(files)!=1: raise SystemExit("Specify original WAV explicitly; expected exactly one matching Downloads file")
    result=analyze(files[0])
    payload=json.dumps(result,ensure_ascii=True,indent=2)
    if args.output:
        with args.output.open("x",encoding="utf-8") as f: f.write(payload+"\n")
    print(payload)
