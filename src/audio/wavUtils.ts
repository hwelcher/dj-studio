/**
 * Encodes a Web Audio AudioBuffer into a 16-bit PCM WAV Blob.
 * Fast, lossless, universally decodable across all browsers.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Extracts normalized waveform peak values (0..1) for fast neon waveform drawing.
 */
export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 160): number[] {
  const channelData = buffer.getChannelData(0);
  const secondChannel = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = channelData.length;
  if (totalSamples === 0) return new Array(bucketCount).fill(0.05);

  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += step) {
      let val = Math.abs(channelData[j]);
      if (secondChannel) {
        val = Math.max(val, Math.abs(secondChannel[j]));
      }
      if (val > peak) peak = val;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  // Softly normalize so quiet recordings still look legible on the timeline
  const scale = maxPeak < 0.25 ? 0.7 / maxPeak : 1 / Math.max(maxPeak, 0.85);
  return peaks.map((p) => Math.min(1, Math.max(0.04, p * scale)));
}

/**
 * Convert a Blob to Base64 string (for .djproj portable file export).
 */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Convert Base64 string back to Blob (for .djproj import).
 */
export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
