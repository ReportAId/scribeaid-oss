"""
Test suite per l'endpoint /report/generate.

Verifica:
- Filtro contenuto non medico (check rilevanza)
- Generazione referto con 3 sezioni default
- Generazione referto con sezioni custom
- Sezioni presenti/assenti nella trascrizione
- Trascrizione vuota
- Template mancante
"""

import json
import logging
import unittest
from unittest.mock import MagicMock, patch, call

from fastapi.testclient import TestClient

from backend.visit_guard import VisitCheck

from backend.main import (
    app,
    MedicalReportSection,
    StructuredMedicalReport,
    REPORT_SECTION_TEMPLATES,
)

# --- Fixtures ---

DEFAULT_TEMPLATE = [dict(s) for s in REPORT_SECTION_TEMPLATES]

MEDICAL_TRANSCRIPTION = (
    "Il paziente Mario Rossi, 45 anni, si presenta per controllo di routine. "
    "Riferisce storia familiare di ipertensione da parte paterna. "
    "Non allergie note a farmaci. Pregresso intervento di appendicectomia nel 2010. "
    "Pressione arteriosa 145/90 mmHg, frequenza cardiaca 78 bpm. "
    "Si riscontra lieve ipertensione arteriosa. "
    "Prescrivo Ramipril 5mg una volta al giorno. Controllo tra 3 mesi."
)

NON_MEDICAL_TRANSCRIPTION = (
    "Ieri sera ho visto la partita del Milan, hanno giocato benissimo. "
    "Poi siamo andati a cena e abbiamo mangiato una pizza margherita. "
    "Il tempo era bello, faceva caldo."
)

PARTIAL_TRANSCRIPTION = (
    "Il paziente riferisce cefalea da tre giorni. "
    "Pressione arteriosa 130/85 mmHg."
)


def _make_structured_report(sections):
    """Helper per creare un StructuredMedicalReport da una lista di dict."""
    return StructuredMedicalReport(
        sections=[
            MedicalReportSection(
                id=s["id"],
                content=s.get("content", ""),
            )
            for s in sections
        ]
    )


class TestMedicalRelevanceCheck(unittest.TestCase):
    """Test del filtro contenuto non medico."""

    def test_non_medical_text_returns_is_medical_false(self):
        """Testo non medico -> is_medical=False, nessun referto generato."""
        with patch("backend.main._client") as mock_client, \
             patch("backend.main.visit_guard.check_visit") as mock_responses_text:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("not_visit", "Nessuna visita.")

            payload = {
                "transcriptionText": NON_MEDICAL_TRANSCRIPTION,
                "customTemplate": DEFAULT_TEMPLATE,
            }

            with TestClient(app) as client:
                response = client.post("/report/generate", json=payload)

            self.assertEqual(response.status_code, 200)
            data = response.json()

            self.assertFalse(data["is_medical"])
            self.assertEqual(data["visit_check"]["verdict"], "not_visit")
            self.assertEqual(data["sections"], [])
            self.assertEqual(data["report"], "")

    def test_medical_text_passes_relevance_check(self):
        """Testo medico -> check superato, referto generato normalmente."""
        mock_report = _make_structured_report([
            {"id": "anamnesis", "title": "Anamnesi", "content": "Ipertensione familiare.", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione odierna", "content": "PA 145/90.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "Ramipril 5mg.", "order": 3},
        ])

        with patch("backend.main._client") as mock_client, \
             patch("backend.main.visit_guard.check_visit") as mock_responses_text, \
             patch("backend.main._structured_completion") as mock_structured:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("visit", "")
            mock_structured.return_value = mock_report

            payload = {
                "transcriptionText": MEDICAL_TRANSCRIPTION,
                "customTemplate": DEFAULT_TEMPLATE,
            }

            with TestClient(app) as client:
                response = client.post("/report/generate", json=payload)

            self.assertEqual(response.status_code, 200)
            data = response.json()

            self.assertNotIn("is_medical", data)
            self.assertIn("sections", data)
            self.assertGreater(len(data["sections"]), 0)

    def test_relevance_check_uses_lightweight_model(self):
        """Il check di rilevanza usa per default gpt-4.1-mini (economico)."""
        with patch("backend.main._client") as mock_client, \
             patch("backend.main.visit_guard.check_visit") as mock_responses_text:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("not_visit", "Nessuna visita.")

            payload = {
                "transcriptionText": NON_MEDICAL_TRANSCRIPTION,
                "customTemplate": DEFAULT_TEMPLATE,
            }

            with TestClient(app) as client:
                client.post("/report/generate", json=payload)

            # Verifica che il primo argomento del modello sia gpt-4.1-mini
            args, kwargs = mock_responses_text.call_args
            self.assertEqual(args[1], "gpt-4.1-mini")


class TestReportGeneration(unittest.TestCase):
    """Test della generazione referto con diverse configurazioni di sezioni."""

    def _generate(self, transcription, template, ai_sections, doctor_notes=None):
        """Helper: chiama /report/generate con mock e ritorna il JSON."""
        mock_report = _make_structured_report(ai_sections)

        with patch("backend.main._client") as mock_client, \
             patch("backend.main.visit_guard.check_visit") as mock_responses_text, \
             patch("backend.main._structured_completion") as mock_structured:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("visit", "")
            mock_structured.return_value = mock_report

            payload = {
                "transcriptionText": transcription,
                "customTemplate": template,
            }
            if doctor_notes:
                payload["doctorNotes"] = doctor_notes

            with TestClient(app) as client:
                response = client.post("/report/generate", json=payload)

            return response.status_code, response.json()

    def test_default_3_sections_all_populated(self):
        """Trascrizione completa -> tutte e 3 le sezioni popolate."""
        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "Ipertensione familiare paterna. No allergie.", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione odierna", "content": "PA 145/90. FC 78 bpm.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "Ramipril 5mg/die. Controllo a 3 mesi.", "order": 3},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, DEFAULT_TEMPLATE, ai_sections)

        self.assertEqual(status, 200)
        sections = data["sections"]
        self.assertEqual(len(sections), 3)

        section_ids = [s["id"] for s in sections]
        self.assertEqual(section_ids, ["anamnesis", "current_evaluation", "conclusions"])

        for s in sections:
            self.assertTrue(len(s["content"]) > 0, f"Sezione {s['id']} non dovrebbe essere vuota")

    def test_partial_transcription_some_sections_empty(self):
        """Trascrizione parziale -> solo alcune sezioni popolate, le altre vuote."""
        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione odierna", "content": "Cefalea da 3 giorni. PA 130/85.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "", "order": 3},
        ]

        status, data = self._generate(PARTIAL_TRANSCRIPTION, DEFAULT_TEMPLATE, ai_sections)

        self.assertEqual(status, 200)
        sections = data["sections"]
        self.assertEqual(len(sections), 3)

        by_id = {s["id"]: s for s in sections}
        self.assertEqual(by_id["anamnesis"]["content"], "")
        self.assertGreater(len(by_id["current_evaluation"]["content"]), 0)
        self.assertEqual(by_id["conclusions"]["content"], "")

    def test_custom_template_with_5_sections(self):
        """Template custom con 5 sezioni -> il referto le include tutte."""
        custom_template = [
            {"id": "motivo_visita", "title": "Motivo della visita", "description": "Perché il paziente è qui", "order": 1},
            {"id": "anamnesi_remota", "title": "Anamnesi remota", "description": "Storia clinica passata", "order": 2},
            {"id": "esame_obiettivo", "title": "Esame obiettivo", "description": "Rilievi clinici", "order": 3},
            {"id": "diagnosi", "title": "Diagnosi", "description": "Diagnosi formulata", "order": 4},
            {"id": "piano_terapeutico", "title": "Piano terapeutico", "description": "Terapia e follow-up", "order": 5},
        ]

        ai_sections = [
            {"id": "motivo_visita", "title": "Motivo della visita", "content": "Controllo di routine.", "order": 1},
            {"id": "anamnesi_remota", "title": "Anamnesi remota", "content": "Appendicectomia nel 2010.", "order": 2},
            {"id": "esame_obiettivo", "title": "Esame obiettivo", "content": "PA 145/90 mmHg.", "order": 3},
            {"id": "diagnosi", "title": "Diagnosi", "content": "Ipertensione arteriosa.", "order": 4},
            {"id": "piano_terapeutico", "title": "Piano terapeutico", "content": "Ramipril 5mg.", "order": 5},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, custom_template, ai_sections)

        self.assertEqual(status, 200)
        sections = data["sections"]
        self.assertEqual(len(sections), 5)

        returned_ids = [s["id"] for s in sections]
        self.assertEqual(returned_ids, ["motivo_visita", "anamnesi_remota", "esame_obiettivo", "diagnosi", "piano_terapeutico"])

    def test_single_section_template(self):
        """Template con una sola sezione -> il referto ha solo quella."""
        single_template = [
            {"id": "note_cliniche", "title": "Note cliniche", "description": "Note generiche", "order": 1},
        ]
        ai_sections = [
            {"id": "note_cliniche", "title": "Note cliniche", "content": "Paziente iperteso.", "order": 1},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, single_template, ai_sections)

        self.assertEqual(status, 200)
        self.assertEqual(len(data["sections"]), 1)
        self.assertEqual(data["sections"][0]["id"], "note_cliniche")
        self.assertEqual(data["sections"][0]["content"], "Paziente iperteso.")

    def test_ai_returns_unrecognized_section_id(self):
        """Se l'AI genera un id non presente nel template, la sezione viene ignorata."""
        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "No allergie.", "order": 1},
            {"id": "invented_section", "title": "Inventata", "content": "Blah blah.", "order": 2},
            {"id": "current_evaluation", "title": "Valutazione odierna", "content": "PA 130/85.", "order": 3},
            {"id": "conclusions", "title": "Conclusioni", "content": "Follow-up.", "order": 4},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, DEFAULT_TEMPLATE, ai_sections)

        self.assertEqual(status, 200)
        section_ids = [s["id"] for s in data["sections"]]
        self.assertNotIn("invented_section", section_ids)
        self.assertEqual(len(data["sections"]), 3)

    def test_sections_preserve_template_order(self):
        """Le sezioni nel referto rispettano l'ordine del template."""
        reversed_template = [
            {"id": "conclusions", "title": "Conclusioni", "description": "Terapia", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione", "description": "Esame", "order": 2},
            {"id": "anamnesis", "title": "Anamnesi", "description": "Storia", "order": 3},
        ]

        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "No allergie.", "order": 3},
            {"id": "current_evaluation", "title": "Valutazione", "content": "PA ok.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "Follow-up.", "order": 1},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, reversed_template, ai_sections)

        self.assertEqual(status, 200)
        returned_ids = [s["id"] for s in data["sections"]]
        self.assertEqual(returned_ids, ["conclusions", "current_evaluation", "anamnesis"])

    def test_doctor_notes_are_passed_to_prompt(self):
        """Le note del medico vengono incluse nel prompt inviato all'AI."""
        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "N/R.", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione", "content": "PA ok.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "Controllo.", "order": 3},
        ]

        with patch("backend.main._client") as mock_client, \
             patch("backend.main.visit_guard.check_visit") as mock_responses_text, \
             patch("backend.main._structured_completion") as mock_structured:
            mock_client.return_value = object()
            mock_responses_text.return_value = VisitCheck("visit", "")
            mock_structured.return_value = _make_structured_report(ai_sections)

            payload = {
                "transcriptionText": MEDICAL_TRANSCRIPTION,
                "customTemplate": DEFAULT_TEMPLATE,
                "doctorNotes": "Paziente ansioso, consigliare rilassamento.",
            }

            with TestClient(app) as client:
                client.post("/report/generate", json=payload)

            # Verifica che le note compaiano nei messaggi passati a _structured_completion
            _, kwargs = mock_structured.call_args
            messages = kwargs["messages"]
            user_message = messages[1]["content"]
            self.assertIn("Paziente ansioso", user_message)
            self.assertIn("priorità sulla trascrizione", user_message)
            # The model only writes id + content, so the prompt names each id.
            system_message = messages[0]["content"]
            for section in DEFAULT_TEMPLATE:
                self.assertIn(f'id: "{section["id"]}"', system_message)

    def test_response_contains_report_json(self):
        """La risposta contiene un campo 'report' con JSON valido delle sezioni."""
        ai_sections = [
            {"id": "anamnesis", "title": "Anamnesi", "content": "Test.", "order": 1},
            {"id": "current_evaluation", "title": "Valutazione", "content": "Test.", "order": 2},
            {"id": "conclusions", "title": "Conclusioni", "content": "Test.", "order": 3},
        ]

        status, data = self._generate(MEDICAL_TRANSCRIPTION, DEFAULT_TEMPLATE, ai_sections)

        self.assertEqual(status, 200)
        self.assertIn("report", data)
        parsed = json.loads(data["report"])
        self.assertIsInstance(parsed, list)
        self.assertEqual(len(parsed), 3)


class TestReportGenerationErrors(unittest.TestCase):
    """Test dei casi d'errore."""

    def test_empty_transcription_returns_error(self):
        """Trascrizione vuota -> errore 500."""
        with patch("backend.main._client") as mock_client:
            mock_client.return_value = object()

            payload = {
                "transcriptionText": "",
                "customTemplate": DEFAULT_TEMPLATE,
            }

            with TestClient(app, raise_server_exceptions=False) as client:
                response = client.post("/report/generate", json=payload)

            self.assertEqual(response.status_code, 500)

    def test_missing_template_returns_error(self):
        """Template mancante -> errore 500."""
        with patch("backend.main._client") as mock_client:
            mock_client.return_value = object()

            payload = {
                "transcriptionText": MEDICAL_TRANSCRIPTION,
            }

            with TestClient(app, raise_server_exceptions=False) as client:
                response = client.post("/report/generate", json=payload)

            self.assertEqual(response.status_code, 500)

    def _generate_with_provider(self, parse):
        """Runs the report through the real _structured_completion."""
        provider = MagicMock()
        provider.responses.parse.side_effect = parse
        with patch("backend.main._client", return_value=provider), \
             patch("backend.main.visit_guard.check_visit",
                   return_value=VisitCheck("visit", "")), \
             self.assertLogs("reportaid_backend", level=logging.INFO) as logs:
            with TestClient(app) as client:
                response = client.post("/report/generate", json={
                    "transcriptionText": MEDICAL_TRANSCRIPTION,
                    "customTemplate": DEFAULT_TEMPLATE,
                })
        return response, "\n".join(logs.output)

    def test_provider_failure_is_a_502_not_an_empty_report(self):
        """Errore del provider -> 502 con messaggio, nessun log di successo."""
        response, logs = self._generate_with_provider(
            RuntimeError("upstream down"))

        self.assertEqual(response.status_code, 502)
        self.assertIn("Non è stato possibile generare il referto",
                      response.json()["detail"])
        self.assertNotIn('status="success"', logs)
        self.assertIn('event=report_generation_completed', logs)
        self.assertIn('status="failed"', logs)
        self.assertNotIn("upstream down", logs)
        self.assertNotIn(MEDICAL_TRANSCRIPTION, logs)

    def test_unparseable_answer_is_a_502(self):
        """Risposta non interpretabile -> 502."""
        answer = MagicMock(usage=None, output_parsed=None, output_text="")
        response, logs = self._generate_with_provider(lambda **_: answer)

        self.assertEqual(response.status_code, 502)
        self.assertIn('status="failed"', logs)

    def test_empty_but_successful_answer_is_a_200(self):
        """Nessun contenuto pertinente non è un errore: sezioni vuote, 200."""
        answer = MagicMock(
            usage=None, output_parsed=StructuredMedicalReport(sections=[]))
        response, logs = self._generate_with_provider(lambda **_: answer)

        self.assertEqual(response.status_code, 200)
        self.assertTrue(all(s["content"] == "" for s in response.json()["sections"]))
        self.assertIn('status="success"', logs)


if __name__ == "__main__":
    unittest.main()
