#!/usr/bin/env python3
"""
Test script per la funzione generate_report con structured outputs.
Utilizza dati seed per testare la generazione di referti medici strutturati.
"""

import os
import json
from typing import Dict, Any
from main import generate_report, ReportRequest

# Configura la chiave API OpenAI (se non già impostata)
if not os.getenv("OPENAI_API_KEY"):
    print(
        "⚠️  OPENAI_API_KEY non impostata. Imposta la variabile d'ambiente prima di eseguire il test."
    )
    print("   export OPENAI_API_KEY='your-api-key-here'")
    exit(1)

# Dati seed per il test
TEST_TRANSCRIPTION = """
Il paziente Mario Rossi, 45 anni, si presenta per controllo di routine.

Anamnesi: Il paziente riferisce storia familiare di ipertensione da parte paterna. 
Non allergie note a farmaci. Pregresso intervento di appendicectomia nel 2010.
Non fumatore, beve occasionalmente vino ai pasti.

Motivo della visita: Controllo generale di salute, il paziente lamenta stanchezza nelle ultime settimane
e occasionali mal di testa al risveglio.

Esame obiettivo: Paziente in buone condizioni generali. 
Pressione arteriosa 145/90 mmHg, frequenza cardiaca 78 bpm regolare.
Peso 82 kg, altezza 175 cm, BMI 26.8.
Auscultazione cardiaca: toni cardiaci validi, nessun soffio.
Auscultazione polmonare: murmure vescicolare presente bilateralmente.
Addome: trattabile, non dolente, non organomegalie palpabili.

Conclusioni: Si riscontra lieve ipertensione arteriosa. 
Consiglio controllo pressorio domiciliare per una settimana.
Prescrivo ACE-inibitore Ramipril 5mg una volta al giorno.
Controllo tra 3 mesi con esami ematochimici completi.
Consiglio attività fisica regolare e riduzione del sodio nella dieta.
"""

DOCTOR_NOTES = """
Note aggiuntive del medico:
- Paziente collaborativo e aderente alle terapie
- Stress lavorativo recente potrebbe contribuire all'ipertensione
- Consigliare tecniche di rilassamento
"""


def test_generate_report():
    """Test della funzione generate_report con dati seed."""

    print("🧪 Avvio test generate_report...")
    print("=" * 60)

    try:
        # Crea la richiesta di test
        request = ReportRequest(
            transcriptionText=TEST_TRANSCRIPTION, doctorNotes=DOCTOR_NOTES
        )

        print("📝 Trascrizione di input:")
        print("-" * 30)
        print(
            TEST_TRANSCRIPTION[:200] + "..."
            if len(TEST_TRANSCRIPTION) > 200
            else TEST_TRANSCRIPTION
        )
        print()

        print("📋 Note del medico:")
        print("-" * 30)
        print(DOCTOR_NOTES)
        print()

        print("🤖 Chiamata a generate_report...")
        print("-" * 30)

        # Esegui la funzione
        result = generate_report(request)

        print("✅ Risposta ricevuta!")
        print()

        # Verifica la struttura della risposta
        assert isinstance(result, dict), "La risposta deve essere un dizionario"
        assert "report" in result, "La risposta deve contenere 'report'"
        assert "sections" in result, "La risposta deve contenere 'sections'"

        sections = result.get("sections", [])
        assert isinstance(sections, list), "Le sections devono essere una lista"
        assert len(sections) >= 3, (
            f"Devono esserci almeno 3 sezioni, trovate {len(sections)}"
        )

        print("📊 Struttura della risposta:")
        print("-" * 30)
        print(f"Numero di sezioni: {len(sections)}")

        # Stampa ogni sezione
        for i, section in enumerate(sections, 1):
            print(f"\n📄 Sezione {i}:")
            print(f"   ID: {section.get('id', 'N/A')}")
            print(f"   Titolo: {section.get('title', 'N/A')}")
            print(f"   Ordine: {section.get('order', 'N/A')}")
            print(
                f"   Contenuto: {section.get('content', 'N/A')[:100]}{'...' if len(section.get('content', '')) > 100 else ''}"
            )

        # Verifica che le sezioni obbligatorie siano presenti
        section_ids = {s.get("id") for s in sections}
        required_ids = {"anamnesis", "current_evaluation", "conclusions"}

        missing_ids = required_ids - section_ids
        if missing_ids:
            print(f"\n⚠️  Sezioni mancanti: {missing_ids}")
        else:
            print(f"\n✅ Tutte le sezioni obbligatorie sono presenti: {required_ids}")

        # Stampa il JSON completo (formattato)
        print("\n📋 Report JSON completo:")
        print("-" * 30)
        try:
            report_data = json.loads(result["report"])
            print(json.dumps(report_data, indent=2, ensure_ascii=False))
        except json.JSONDecodeError:
            print("❌ Errore nel parsing del JSON del report")
            print(f"Raw report: {result['report']}")

        print("\n🎉 Test completato con successo!")
        return True

    except Exception as e:
        print(f"\n❌ Errore durante il test: {str(e)}")
        print(f"Tipo errore: {type(e).__name__}")
        import traceback

        traceback.print_exc()
        return False


def test_empty_transcription():
    """Test con trascrizione vuota per verificare la gestione degli errori."""

    print("\n🧪 Test con trascrizione vuota...")
    print("=" * 60)

    try:
        request = ReportRequest(transcriptionText="", doctorNotes=None)

        result = generate_report(request)
        print("❌ Il test dovrebbe fallire con trascrizione vuota!")
        return False

    except RuntimeError as e:
        print(f"✅ Errore gestito correttamente: {str(e)}")
        return True
    except Exception as e:
        print(f"❌ Errore inaspettato: {str(e)}")
        return False


def main():
    """Esegue tutti i test."""

    print("🚀 Avvio suite di test per generate_report")
    print("=" * 80)

    tests_passed = 0
    total_tests = 2

    # Test principale
    if test_generate_report():
        tests_passed += 1

    # Test con trascrizione vuota
    if test_empty_transcription():
        tests_passed += 1

    print("\n" + "=" * 80)
    print(f"📊 Risultati finali: {tests_passed}/{total_tests} test passati")

    if tests_passed == total_tests:
        print("🎉 Tutti i test sono passati!")
        exit(0)
    else:
        print("❌ Alcuni test sono falliti!")
        exit(1)


if __name__ == "__main__":
    main()
