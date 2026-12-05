import unittest
from unittest.mock import MagicMock, patch

from pydantic import BaseModel

from backend import main


class _Answer(BaseModel):
    text: str


class StructuredCompletionReasoningTest(unittest.TestCase):
    def _call(self) -> dict:
        client = MagicMock()
        client.responses.parse.return_value.usage = None
        client.responses.parse.return_value.output_parsed = _Answer(text="ok")
        main._structured_completion(
            client, "gpt-5.5", [{"role": "user", "content": "x"}], _Answer
        )
        return client.responses.parse.call_args.kwargs

    def test_sends_the_configured_reasoning_effort(self) -> None:
        with patch.object(main, "_REASONING_EFFORT", "medium"):
            kwargs = self._call()
        self.assertEqual(kwargs["reasoning"], {"effort": "medium"})

    def test_defaults_to_an_effort_newer_models_accept(self) -> None:
        # "minimal" is rejected by every model after gpt-5.
        self.assertEqual(self._call()["reasoning"], {"effort": "low"})


    def test_asks_the_provider_not_to_store_the_report(self) -> None:
        self.assertIs(self._call()["store"], False)


if __name__ == "__main__":
    unittest.main()
