import os
import unittest
from pathlib import Path
from unittest.mock import Mock
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session, sessionmaker

from backend.persistence import (
    Account,
    OwnerContext,
    OwnerScopedSessionFactory,
    StorageMode,
    StorageSettings,
    configure_persistence,
)
from backend.readiness import ReadinessRegistry


class StorageSettingsTest(unittest.TestCase):
    def test_local_mode_is_the_default_and_needs_no_database(self) -> None:
        settings = StorageSettings.from_env({})

        self.assertEqual(settings.mode, StorageMode.LOCAL)
        self.assertIsNone(settings.database_url)

    def test_postgres_mode_requires_a_database_url(self) -> None:
        with self.assertRaisesRegex(ValueError, "DATABASE_URL is required"):
            StorageSettings.from_env({"STORAGE_MODE": "postgres"})

    def test_pool_configuration_is_parsed(self) -> None:
        settings = StorageSettings.from_env(
            {
                "STORAGE_MODE": "postgres",
                "DATABASE_URL": "postgresql+psycopg://localhost/scribeaid",
                "DATABASE_POOL_SIZE": "7",
                "DATABASE_MAX_OVERFLOW": "3",
                "DATABASE_POOL_TIMEOUT_SECONDS": "12",
                "DATABASE_CONNECT_TIMEOUT_SECONDS": "4",
            }
        )

        self.assertEqual(settings.pool_size, 7)
        self.assertEqual(settings.max_overflow, 3)
        self.assertEqual(settings.pool_timeout_seconds, 12)
        self.assertEqual(settings.connect_timeout_seconds, 4)

    def test_unknown_storage_mode_is_rejected(self) -> None:
        with self.assertRaisesRegex(ValueError, "Unsupported STORAGE_MODE"):
            StorageSettings.from_env({"STORAGE_MODE": "rds"})


class PersistenceRuntimeTest(unittest.TestCase):
    def test_local_mode_does_not_construct_a_database(self) -> None:
        registry = ReadinessRegistry()
        database_factory = Mock(side_effect=AssertionError("database constructed"))

        runtime = configure_persistence(
            registry,
            settings=StorageSettings(),
            database_factory=database_factory,
        )

        self.assertIsNone(runtime.database)
        self.assertEqual(registry.evaluate(), {})
        database_factory.assert_not_called()

    def test_postgres_mode_registers_database_readiness(self) -> None:
        registry = ReadinessRegistry()
        database = Mock()
        database.is_ready.return_value = True
        settings = StorageSettings(
            mode=StorageMode.POSTGRES,
            database_url="postgresql+psycopg://localhost/scribeaid",
        )

        runtime = configure_persistence(
            registry,
            settings=settings,
            database_factory=Mock(return_value=database),
        )

        self.assertIs(runtime.database, database)
        self.assertEqual(registry.evaluate(), {"database": "ready"})
        runtime.close()
        database.close.assert_called_once_with()


class OwnerScopedSessionFactoryTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite+pysqlite:///:memory:")
        self.factory = sessionmaker(bind=self.engine, class_=Session)

    def tearDown(self) -> None:
        self.engine.dispose()

    def test_session_carries_its_owner_context(self) -> None:
        owner = OwnerContext(account_id=uuid4())
        sessions = OwnerScopedSessionFactory(self.factory, owner)

        with sessions.session() as scoped:
            self.assertEqual(scoped.owner, owner)
            self.assertIsInstance(scoped.session, Session)

    def test_factory_rejects_a_missing_owner_context(self) -> None:
        with self.assertRaisesRegex(ValueError, "OwnerContext is required"):
            OwnerScopedSessionFactory(self.factory, None)  # type: ignore[arg-type]


@unittest.skipUnless(
    os.getenv("TEST_DATABASE_URL"),
    "TEST_DATABASE_URL is required for PostgreSQL integration tests",
)
class PostgresIntegrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.database_url = os.environ["TEST_DATABASE_URL"]
        cls.backend_dir = Path(__file__).resolve().parents[1]
        cls.alembic = Config(str(cls.backend_dir / "alembic.ini"))
        cls.alembic.set_main_option(
            "script_location", str(cls.backend_dir / "migrations")
        )
        cls.previous_storage_mode = os.environ.get("STORAGE_MODE")
        cls.previous_database_url = os.environ.get("DATABASE_URL")
        os.environ["STORAGE_MODE"] = "postgres"
        os.environ["DATABASE_URL"] = cls.database_url

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.previous_storage_mode is None:
            os.environ.pop("STORAGE_MODE", None)
        else:
            os.environ["STORAGE_MODE"] = cls.previous_storage_mode
        if cls.previous_database_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = cls.previous_database_url

    def test_migration_upgrade_downgrade_cycle(self) -> None:
        engine = create_engine(self.database_url)
        try:
            command.downgrade(self.alembic, "base")
            self.assertNotIn("accounts", inspect(engine).get_table_names())

            command.upgrade(self.alembic, "head")
            self.assertIn("accounts", inspect(engine).get_table_names())

            command.downgrade(self.alembic, "base")
            self.assertNotIn("accounts", inspect(engine).get_table_names())

            command.upgrade(self.alembic, "head")
        finally:
            engine.dispose()

    def test_postgres_readiness_and_owner_transaction(self) -> None:
        command.upgrade(self.alembic, "head")
        registry = ReadinessRegistry()
        settings = StorageSettings(
            mode=StorageMode.POSTGRES,
            database_url=self.database_url,
            pool_size=2,
            max_overflow=0,
        )
        runtime = configure_persistence(registry, settings=settings)
        self.assertIsNotNone(runtime.database)

        try:
            self.assertEqual(registry.evaluate(), {"database": "ready"})
            owner = OwnerContext(account_id=uuid4())
            assert runtime.database is not None
            with runtime.database.sessions_for(owner).session() as scoped:
                scoped.session.add(Account(id=owner.account_id))

            with runtime.database.engine.connect() as connection:
                account_ids = connection.execute(select(Account.id)).scalars().all()
            self.assertIn(owner.account_id, account_ids)
        finally:
            runtime.close()


if __name__ == "__main__":
    unittest.main()
