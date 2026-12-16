export interface WebRtcSignalMessage {
  roomId: string;
  studentId: string;
  from: 'student' | 'teacher';
  signalType: 'offer' | 'answer' | 'ice' | 'stop' | 'request';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const WEBRTC_MAX_BITRATE_BPS = 450_000; // 450 kbps cap for crisp text without congestion
export const WEBRTC_MAX_FRAMERATE = 15;

export async function acquireOptimizedScreenStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ chia sẻ màn hình WebRTC.');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: {
      width: { ideal: 1280, max: 1280 },
      height: { ideal: 720, max: 720 },
      frameRate: { ideal: 12, min: 10, max: WEBRTC_MAX_FRAMERATE },
    },
    audio: false,
  });

  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    // Prioritize crisp text/math formulas over smooth motion
    try {
      if ('contentHint' in videoTrack) {
        videoTrack.contentHint = 'detail';
      }
    } catch {
      // Some browsers expose contentHint read-only
    }
    try {
      await videoTrack.applyConstraints({
        width: { max: 1280 },
        height: { max: 720 },
        frameRate: { ideal: 12, max: WEBRTC_MAX_FRAMERATE },
      });
    } catch {
      // Ignore if track refuses post-acquisition constraint refinement
    }
  }

  return stream;
}

export async function applySenderBitrateCap(
  pc: RTCPeerConnection,
  maxBitrate = WEBRTC_MAX_BITRATE_BPS,
  maxFramerate = WEBRTC_MAX_FRAMERATE
): Promise<void> {
  const senders = pc.getSenders();
  for (const sender of senders) {
    if (sender.track?.kind !== 'video') continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = maxBitrate;
      params.encodings[0].maxFramerate = maxFramerate;
      await sender.setParameters(params);
    } catch {
      // Ignore browser-specific setParameters limitations
    }
  }
}

export class StudentWebRtcBroadcaster {
  private pc: RTCPeerConnection | null = null;
  private stream: MediaStream | null = null;
  private roomId: string;
  private studentId: string;
  private sendSignal: (msg: WebRtcSignalMessage) => void;
  private onEnded?: () => void;

  constructor(
    roomId: string,
    studentId: string,
    sendSignal: (msg: WebRtcSignalMessage) => void,
    onEnded?: () => void
  ) {
    this.roomId = roomId;
    this.studentId = studentId;
    this.sendSignal = sendSignal;
    this.onEnded = onEnded;
  }

  isActive(): boolean {
    return Boolean(this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live'));
  }

  async start(): Promise<void> {
    this.stop(false);
    const stream = await acquireOptimizedScreenStream();
    this.stream = stream;

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        this.stop(true);
        this.onEnded?.();
      };
    }

    await this.createOffer();
  }

  async createOffer(): Promise<void> {
    if (!this.stream || !this.isActive()) return;
    this.closePeerOnly();

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;

    this.stream.getTracks().forEach((track) => {
      pc.addTrack(track, this.stream!);
    });

    await applySenderBitrateCap(pc, WEBRTC_MAX_BITRATE_BPS, WEBRTC_MAX_FRAMERATE);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal({
          roomId: this.roomId,
          studentId: this.studentId,
          from: 'student',
          signalType: 'ice',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    this.sendSignal({
      roomId: this.roomId,
      studentId: this.studentId,
      from: 'student',
      signalType: 'offer',
      sdp: offer,
    });
  }

  async handleTeacherSignal(msg: WebRtcSignalMessage): Promise<void> {
    if (msg.from !== 'teacher') return;
    if (msg.signalType === 'request') {
      if (this.isActive()) {
        await this.createOffer();
      }
      return;
    }
    if (!this.pc) return;
    try {
      if (msg.signalType === 'answer' && msg.sdp) {
        if (this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await applySenderBitrateCap(this.pc, WEBRTC_MAX_BITRATE_BPS, WEBRTC_MAX_FRAMERATE);
        }
      } else if (msg.signalType === 'ice' && msg.candidate) {
        await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // Ignore stale ICE/SDP races
    }
  }

  private closePeerOnly(): void {
    if (this.pc) {
      try {
        this.pc.onicecandidate = null;
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
  }

  stop(notifyTeacher = true): void {
    this.closePeerOnly();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        t.onended = null;
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      this.stream = null;
    }
    if (notifyTeacher) {
      this.sendSignal({
        roomId: this.roomId,
        studentId: this.studentId,
        from: 'student',
        signalType: 'stop',
      });
    }
  }
}

export class TeacherWebRtcReceiverPool {
  private peers = new Map<string, RTCPeerConnection>();
  private streams = new Map<string, MediaStream>();
  private sendSignal: (msg: WebRtcSignalMessage) => void;
  private onStreamsChanged: (streams: Record<string, MediaStream>) => void;

  constructor(
    sendSignal: (msg: WebRtcSignalMessage) => void,
    onStreamsChanged: (streams: Record<string, MediaStream>) => void
  ) {
    this.sendSignal = sendSignal;
    this.onStreamsChanged = onStreamsChanged;
  }

  private emitStreams(): void {
    const map: Record<string, MediaStream> = {};
    this.streams.forEach((stream, stuId) => {
      map[stuId] = stream;
    });
    this.onStreamsChanged(map);
  }

  async handleStudentSignal(msg: WebRtcSignalMessage): Promise<void> {
    if (msg.from !== 'student') return;
    const { roomId, studentId, signalType } = msg;

    if (signalType === 'stop') {
      this.closeStudent(studentId);
      return;
    }

    if (signalType === 'offer' && msg.sdp) {
      this.closeStudent(studentId, false);
      const pc = new RTCPeerConnection(RTC_CONFIG);
      this.peers.set(studentId, pc);

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        this.streams.set(studentId, stream);
        this.emitStreams();
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendSignal({
            roomId,
            studentId,
            from: 'teacher',
            signalType: 'ice',
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          this.closeStudent(studentId);
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({
          roomId,
          studentId,
          from: 'teacher',
          signalType: 'answer',
          sdp: answer,
        });
      } catch {
        this.closeStudent(studentId);
      }
      return;
    }

    if (signalType === 'ice' && msg.candidate) {
      const pc = this.peers.get(studentId);
      if (pc) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {
          // Ignore stale ICE candidates
        }
      }
    }
  }

  requestStudentStream(roomId: string, studentId: string): void {
    this.sendSignal({
      roomId,
      studentId,
      from: 'teacher',
      signalType: 'request',
    });
  }

  closeStudent(studentId: string, emit = true): void {
    const pc = this.peers.get(studentId);
    if (pc) {
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.close();
      } catch {
        // Ignore
      }
      this.peers.delete(studentId);
    }
    const hadStream = this.streams.delete(studentId);
    if (emit && hadStream) {
      this.emitStreams();
    }
  }

  disposeAll(): void {
    Array.from(this.peers.keys()).forEach((stuId) => this.closeStudent(stuId, false));
    this.streams.clear();
    this.emitStreams();
  }
}
