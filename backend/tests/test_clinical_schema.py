import os
import unittest
from pathlib import Path
from uuid import UUID, uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.clinical import Patient, Report, Visit
from backend.persistence import Account


@unittest.skipUnless(
    os.getenv("TEST_DATABASE_URL"),
    "TEST_DATABASE_URL is required for PostgreSQL integration tests",
)
class ClinicalSchemaTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        url = os.environ["TEST_DATABASE_URL"]
        backend_dir = Path(__file__).resolve().parents[1]
        alembic = Config(str(backend_dir / "alembic.ini"))
        alembic.set_main_option("script_location", str(backend_dir / "migrations"))
        env = {"STORAGE_MODE": "postgres", "DATABASE_URL": url}
        previous = {key: os.environ.get(key) for key in env}
        os.environ.update(env)
        try:
            command.upgrade(alembic, "head")
        finally:
            for key, value in previous.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value
        cls.engine = create_engine(url)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.engine.dispose()

    def _visit_with_report(self, session: Session, account_id: UUID) -> UUID:
        patient = Patient(account_id=account_id, fiscal_code="XXXXXX80A01H501C")
        session.add(patient)
        session.flush()
        visit = Visit(account_id=account_id, patient_id=patient.id, template_id="default_0")
        session.add(visit)
        session.flush()
        session.add(
            Report(
                account_id=account_id,
                visit_id=visit.id,
                template_id="default_0",
                sections=[{"id": "demo-conclusioni", "content": "ok"}],
            )
        )
        session.flush()
        return visit.id

    def test_deleting_an_account_deletes_only_its_clinical_data(self) -> None:
        kept, deleted = uuid4(), uuid4()
        with Session(self.engine) as session, session.begin():
            session.add_all([Account(id=kept), Account(id=deleted)])
            session.flush()
            kept_visit_id = self._visit_with_report(session, kept)
            self._visit_with_report(session, deleted)

        with Session(self.engine) as session, session.begin():
            session.delete(session.get(Account, deleted))

        with Session(self.engine) as session:
            for model in (Patient, Visit, Report):
                owners = set(session.scalars(select(model.account_id)).all())
                self.assertNotIn(deleted, owners)
            visit = session.get(Visit, kept_visit_id)
            assert visit is not None and visit.report is not None
            self.assertEqual(visit.report.sections[0]["content"], "ok")

    def test_a_visit_has_at_most_one_report(self) -> None:
        account = uuid4()
        with Session(self.engine) as session, session.begin():
            session.add(Account(id=account))
            session.flush()
            visit_id = self._visit_with_report(session, account)

        with self.assertRaises(IntegrityError):
            with Session(self.engine) as session, session.begin():
                session.add(
                    Report(
                        account_id=account,
                        visit_id=visit_id,
                        template_id="default_0",
                        sections=[],
                    )
                )
