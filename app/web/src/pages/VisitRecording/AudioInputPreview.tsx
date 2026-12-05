import { getApi } from "@/lib/utils";
import { useRef, useEffect } from "react";

export function AudioInputPreview() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const api = getApi();
    let isHalted = false;
    let reader: ReadableStreamDefaultReader<Float32Array>;

    async function readBytes() {
      const byteStream = api.startRecordingByteStream();
      if (!reader) reader = byteStream.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done || isHalted) break;
        if (value) requestAnimationFrame(() => drawVisualizer(value));
      }
    }

    function getAudioLevel(samples: Float32Array) {
      // Compute RMS (root mean square) of the audio data
      return Math.sqrt(
        samples.reduce((sum, val) => sum + val * val, 0) / samples.length,
      );
    }

    function drawVisualizer(data: Float32Array | null) {
      const canvas = ref.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;

      // Clear canvas
      ctx.clearRect(0, 0, width, height);
      if (data === null) return;

      // Get audio level (RMS)
      const level = getAudioLevel(data);
      const intensity = Math.min(Math.max(level, 0), 0.2); // clamp

      const brandColor = "#178b3f"; // hard-coded to keep the recording glow consistent
      // Draw a glow using the brand color and scale the opacity with the audio level
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = intensity;
      ctx.fillStyle = brandColor;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = prevAlpha;
    }

    const eventListeners = [
      api.onRecordingStart(() => {
        isHalted = false;
        readBytes().catch(() => console.error("Failed to read audio input"));
      }),
      api.onRecordingPause(() => {
        isHalted = true;
        drawVisualizer(null); // clear
      }),
      api.onRecordingResume(() => {
        isHalted = false;
        readBytes().catch(() => console.error("Failed to read audio input"));
      }),
      api.onRecordingStop(() => {
        isHalted = true;
        api.stopRecordingByteStream();
      }),
    ];

    return () => {
      api.stopRecordingByteStream();
      eventListeners.forEach((u) => u());
    };
  }, []);

  return (
    <canvas
      className="absolute inset-0 w-full h-full pointer-events-none"
      ref={ref}
    />
  );
}
