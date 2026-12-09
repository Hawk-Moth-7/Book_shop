import os
import sqlite3
from pathlib import Path
from shutil import copy2

BASE_DIR = Path(__file__).resolve().parent

SOURCE_DB = BASE_DIR / "shop.db"
TARGET_DB = Path(os.environ.get(
    "SHOP_DB_PATH", str(SOURCE_DB)
))

TARGET_DB.parent.mkdir(parents=True, exist_ok=True)

if TARGET_DB.exists():
    with sqlite3.connect(TARGET_DB) as conn:
        tables = conn.execute(
            "SELECT name FROM sqlite_master "
            "WHERE type='table' "
            "AND name NOT LIKE 'sqlite_%'"
        ).fetchall()

    if not tables:
        copy2(TARGET_DB, TARGET_DB.with_suffix(".db.bak"))
        copy2(SOURCE_DB, TARGET_DB)
        print("Пустая база заменена исходной.")
    else:
        print("Существующая база сохранена.")
else:
    copy2(SOURCE_DB, TARGET_DB)
    print("База скопирована в хранилище.")