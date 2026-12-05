import unittest

from backend.main import _audio_format_from_mime


class AudioFormatTest(unittest.TestCase):
    def test_browser_recording_types(self) -> None:
        cases = {
            "audio/webm;codecs=opus": "webm",  # Chrome, Firefox, Safari 18.4+
            "audio/mp4; codecs=mp4a.40.2": "mp4",  # Safari before 18.4
            "audio/mp4;codecs=opus": "mp4",
            "audio/x-m4a": "m4a",
            "audio/mpeg": "mp3",
            "audio/wav": "wav",
        }
        for mime, expected in cases.items():
            self.assertEqual(_audio_format_from_mime(mime), expected, mime)


if __name__ == "__main__":
    unittest.main()
