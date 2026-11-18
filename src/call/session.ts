/**
 * Sesi WebRTC satu panggilan. Media peer-to-peer; sinyal (offer/answer/ice) lewat `send` (gateway).
 * Peran: callee (dokter memanggil) menjawab offer; caller (pasien memulai) membuat offer setelah CALL_ACCEPT.
 */

export interface SessionDeps {
  send: (code: string, data: Record<string, unknown>) => void;
  iceServers: RTCIceServer[];
  onLocal: (s: MediaStream | null) => void;
  onRemote: (s: MediaStream | null) => void;
  onConnected: () => void;
  onFailed: (reason: string) => void;
}

export class CallSession {
  private pc: RTCPeerConnection | null = null;
  private local: MediaStream | null = null;
  private pending: RTCIceCandidateInit[] = [];
  private closed = false;

  constructor(private d: SessionDeps, readonly callId: string) {}

  /** Minta kamera+mikrofon dan siapkan koneksi. Melempar bila izin ditolak/tak ada perangkat. */
  async prepare(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("INSECURE_CONTEXT");
    this.local = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true });
    this.d.onLocal(this.local);
    const pc = new RTCPeerConnection({ iceServers: this.d.iceServers });
    this.pc = pc;
    this.local.getTracks().forEach((t) => pc.addTrack(t, this.local!));
    pc.onicecandidate = (ev) => { if (ev.candidate) this.d.send("CALL_SIGNAL", { call_id: this.callId, kind: "ice", payload: ev.candidate.toJSON() }); };
    pc.ontrack = (ev) => this.d.onRemote(ev.streams[0] ?? new MediaStream([ev.track]));
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") this.d.onConnected();
      else if (pc.connectionState === "failed") this.d.onFailed("ICE_FAILED");
    };
  }

  /** Caller: buat offer. */
  async offer(): Promise<void> {
    const pc = this.pc!;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.d.send("CALL_SIGNAL", { call_id: this.callId, kind: "offer", payload: { type: offer.type, sdp: offer.sdp } });
  }

  async signal(kind: string, payload: unknown): Promise<void> {
    const pc = this.pc;
    if (!pc || this.closed) return;
    if (kind === "offer") {
      await pc.setRemoteDescription(payload as RTCSessionDescriptionInit);
      await this.flush();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.d.send("CALL_SIGNAL", { call_id: this.callId, kind: "answer", payload: { type: answer.type, sdp: answer.sdp } });
    } else if (kind === "answer") {
      await pc.setRemoteDescription(payload as RTCSessionDescriptionInit);
      await this.flush();
    } else if (kind === "ice") {
      if (pc.remoteDescription) await pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => undefined);
      else this.pending.push(payload as RTCIceCandidateInit);
    }
  }

  private async flush() {
    for (const c of this.pending.splice(0)) await this.pc?.addIceCandidate(c).catch(() => undefined);
  }

  close() {
    this.closed = true;
    this.local?.getTracks().forEach((t) => t.stop());
    this.pc?.close();
    this.pc = null;
    this.local = null;
    this.d.onLocal(null);
    this.d.onRemote(null);
  }
}

/**
 * Dokter tiruan di halaman yang sama (mode simulasi/uji): menjawab CALL_ACCEPT dengan offer dan membalas
 * answer, memakai stream lokal sebagai "video dokter". Menjalankan jalur sinyal yang sama dengan yang asli.
 */
export class LoopbackDoctor {
  private pc: RTCPeerConnection;
  private pending: RTCIceCandidateInit[] = [];
  constructor(stream: MediaStream, private callId: string, private deliver: (frame: { code: string; data: Record<string, unknown> }) => void) {
    this.pc = new RTCPeerConnection({ iceServers: [] });
    stream.getTracks().forEach((t) => this.pc.addTrack(t.clone(), stream));
    this.pc.onicecandidate = (ev) => { if (ev.candidate) deliver({ code: "CALL_SIGNAL", data: { call_id: callId, kind: "ice", payload: ev.candidate.toJSON() } }); };
  }
  /** Frame dari HMI ke "dokter". */
  async fromHmi(code: string, data: Record<string, unknown>) {
    if (data.call_id !== this.callId) return;
    if (code === "CALL_ACCEPT") {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.deliver({ code: "CALL_SIGNAL", data: { call_id: this.callId, kind: "offer", payload: { type: offer.type, sdp: offer.sdp } } });
    } else if (code === "CALL_SIGNAL") {
      if (data.kind === "answer") {
        await this.pc.setRemoteDescription(data.payload as RTCSessionDescriptionInit);
        for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c).catch(() => undefined);
      } else if (data.kind === "ice") {
        if (this.pc.remoteDescription) await this.pc.addIceCandidate(data.payload as RTCIceCandidateInit).catch(() => undefined);
        else this.pending.push(data.payload as RTCIceCandidateInit);
      }
    }
  }
  close() { this.pc.close(); }
}
