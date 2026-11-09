from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from persistence import Base, StorageMode, StorageSettings
import clinical  # noqa: F401  (registers the clinical tables on Base.metadata)


config = context.config
if config.config_file_name is not None:
    # Keep application loggers enabled when migrations run in-process (e.g. tests).
    fileConfig(config.config_file_name, disable_existing_loggers=False)

settings = StorageSettings.from_env()
if settings.mode is not StorageMode.POSTGRES or not settings.database_url:
    raise RuntimeError(
        "Alembic requires STORAGE_MODE=postgres and DATABASE_URL"
    )

config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
