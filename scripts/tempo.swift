// Perlambat/percepat audio TANPA mengubah nada (AVAudioUnitTimePitch, render offline). Bawaan macOS, tanpa ffmpeg.
// pakai: swift scripts/tempo.swift <masuk.wav> <keluar.wav> <rate>   (rate 0.85 = 15% lebih pelan)
import AVFoundation

let args = CommandLine.arguments
guard args.count == 4, let rate = Float(args[3]) else {
  FileHandle.standardError.write("pakai: swift scripts/tempo.swift masuk.wav keluar.wav 0.85\n".data(using: .utf8)!); exit(1)
}
let input = try AVAudioFile(forReading: URL(fileURLWithPath: args[1]))
let format = input.processingFormat
let engine = AVAudioEngine(), player = AVAudioPlayerNode(), tp = AVAudioUnitTimePitch()
tp.rate = rate; tp.pitch = 0; tp.overlap = 16 // overlap tinggi = suara lebih halus
engine.attach(player); engine.attach(tp)
engine.connect(player, to: tp, format: format)
engine.connect(tp, to: engine.mainMixerNode, format: format)
try engine.enableManualRenderingMode(.offline, format: format, maximumFrameCount: 4096)
try engine.start()
player.scheduleFile(input, at: nil)
player.play()

var settings = input.fileFormat.settings
settings[AVLinearPCMIsNonInterleaved] = false
let output = try AVAudioFile(forWriting: URL(fileURLWithPath: args[2]), settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false)
let buf = AVAudioPCMBuffer(pcmFormat: engine.manualRenderingFormat, frameCapacity: engine.manualRenderingMaximumFrameCount)!
// panjang hasil = panjang asli / rate, + ekor 0,3 dtk agar akhir kalimat tidak terpotong
let total = AVAudioFramePosition(Double(input.length) / Double(rate) + format.sampleRate * 0.3)
while engine.manualRenderingSampleTime < total {
  let n = min(AVAudioFrameCount(total - engine.manualRenderingSampleTime), buf.frameCapacity)
  let st = try engine.renderOffline(n, to: buf)
  if st == .success { try output.write(from: buf) } else if st == .error { FileHandle.standardError.write("render gagal\n".data(using: .utf8)!); exit(1) }
}
player.stop(); engine.stop()
output.close() // tulis header WAV sebelum proses keluar
