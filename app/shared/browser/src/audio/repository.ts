import type { IAudioRepository, AudioData } from "shared-types";

export class AudioRepository implements IAudioRepository {
  async deleteFile(filePath: string): Promise<void> {
    try {
      // browser side implementation
      // Note: In a browser, you typically cannot delete files directly.
      // Instead, you can revoke object URLs if they were created using URL.createObjectURL.
      URL.revokeObjectURL(filePath);
    } catch (error) {
      console.error("[AudioRepository] Error deleting file:", error);
    }
  }

  private async toUint8Array(data: AudioData): Promise<Uint8Array> {
    if (data instanceof Uint8Array) {
      return data;
    } else if (data instanceof ArrayBuffer) {
      return new Uint8Array(data);
    } else if (data instanceof Blob) {
      const arrayBuffer = await data.arrayBuffer();
      return new Uint8Array(arrayBuffer);
    } else {
      console.error(
        "[AudioRepository] Unsupported audio data type:",
        typeof data,
      );
      throw new Error("Unsupported audio data type");
    }
  }

  async saveToFile(data: AudioData): Promise<string> {
    // throw new Error("Method not implemented.");
    // browser side implementation
    const uint8Array = await this.toUint8Array(data);
    const blob = new Blob([uint8Array as Uint8Array<ArrayBuffer>], {
      type: "audio/wav",
    });

    const url = URL.createObjectURL(blob);

    return url;
  }

  async getFromFile(fileURI: string): Promise<Uint8Array<ArrayBuffer>> {
    // get from file URI
    const response = await fetch(fileURI);
    const arrayBuffer = await response.arrayBuffer();
    // Convert ArrayBuffer to Buffer-like object for browser compatibility
    return new Uint8Array(arrayBuffer);
  }
}
