# Создание и наполнение базы данных магазина (ПР3, часть 1).
# Запускать один раз из папки проекта:  python init_db.py
# Если база уже есть — она пересоздаётся с нуля.
# Пользователей в базе нет: аккаунты создаются через регистрацию на сайте.

import os
import sqlite3
from pathlib import Path

DB_PATH = Path(os.environ.get("SHOP_DB_PATH") or (Path(__file__).resolve().parent / "shop.db"))

DB_PATH.parent.mkdir(parents=True, exist_ok=True)
# Книги: название, автор, жанр, год первого издания, страниц, цена, описание, обложка, в «книгах месяца»
BOOKS = [
    ("Война и мир", "Лев Толстой", "Роман-эпопея", 1869, 1300, 890,
     "Судьбы нескольких семей на фоне наполеоновских войн. Книга о войне, любви и поиске смысла жизни.",
     "covers/1.svg", 1),
    ("Преступление и наказание", "Фёдор Достоевский", "Роман", 1866, 560, 520,
     "Бедный студент решается на преступление ради «высокой» идеи и сталкивается с собственной совестью.",
     "covers/2.svg", 1),
    ("Мастер и Маргарита", "Михаил Булгаков", "Роман", 1967, 480, 610,
     "Визит Воланда в Москву 1930-х, история любви и роман о Понтии Пилате в одной книге.",
     "covers/3.svg", 1),
    ("Евгений Онегин", "Александр Пушкин", "Роман в стихах", 1833, 320, 390,
     "Светский денди, влюблённая провинциалка и дуэль. Энциклопедия русской жизни в стихах.",
     "covers/4.svg", 0),
    ("Мёртвые души", "Николай Гоголь", "Поэма", 1842, 448, 450,
     "Чичиков скупает несуществующих крестьян. Сатира на помещичью Россию.",
     "covers/5.svg", 0),
    ("Анна Каренина", "Лев Толстой", "Роман", 1878, 864, 640,
     "Две сюжетные линии: трагедия Анны и счастливая семья Левина.",
     "covers/6.svg", 1),
    ("Отцы и дети", "Иван Тургенев", "Роман", 1862, 288, 340,
     "Спор поколений и нигилист Базаров, который не верит ни во что, кроме науки.",
     "covers/7.svg", 0),
    ("Обломов", "Иван Гончаров", "Роман", 1859, 640, 480,
     "История человека, который так и не встал с дивана, и вопрос о том, что считать жизнью.",
     "covers/8.svg", 1),
    ("Вишнёвый сад", "Антон Чехов", "Пьеса", 1904, 128, 290,
     "Семья разорившихся помещиков теряет имение с вишнёвым садом.",
     "covers/9.svg", 0),
    ("Герой нашего времени", "Михаил Лермонтов", "Роман", 1840, 224, 360,
     "Печорин, пять повестей и первый русский психологический роман.",
     "covers/10.svg", 1),
    ("Идиот", "Фёдор Достоевский", "Роман", 1869, 640, 560,
     "Князь Мышкин возвращается в Россию и сталкивается с миром, где доброта выглядит странностью.",
     "covers/11.svg", 0),
    ("Капитанская дочка", "Александр Пушкин", "Повесть", 1836, 176, 270,
     "Молодой офицер оказывается в центре пугачёвского восстания.",
     "covers/12.svg", 0),
    ("Ревизор", "Николай Гоголь", "Пьеса", 1836, 160, 320,
     "Городничий и вся губерния принимают проходимца за ревизора из столицы. Классическая комедия положений.",
     "covers/13.svg", 0),
    ("Собачье сердце", "Михаил Булгаков", "Повесть", 1925, 250, 330,
     "Профессор превращает пса в человека, а человек в пса оказывается не лучше. Злая и смешная повесть о экспериментах над обществом.",
     "covers/14.svg", 0),
    ("Тихий Дон", "Михаил Шолохов", "Роман-эпопея", 1928, 1500, 950,
     "Донские казаки в годы войн и революций: судьба Григория Мелехова на изломе истории.",
     "covers/15.svg", 0),
    ("Тёмные аллеи", "Иван Бунин", "Рассказы", 1946, 320, 280,
     "Цикл рассказов о любви: нежной, внезапной и всегда обречённой.",
     "covers/16.svg", 0),
]


def main():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # пересоздаём базу с нуля, чтобы скрипт можно было запускать повторно
    cur.executescript("""
        DROP TABLE IF EXISTS feedback;
        DROP TABLE IF EXISTS sessions;
        DROP TABLE IF EXISTS orders;
        DROP TABLE IF EXISTS users;
        DROP TABLE IF EXISTS books;

        CREATE TABLE users (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            name          TEXT    NOT NULL,          -- имя, которое видят в профиле
            email         TEXT    NOT NULL UNIQUE,   -- логин
            password_hash TEXT    NOT NULL,          -- только хеш, пароль не хранится
            created_at    TEXT    NOT NULL           -- дата регистрации
        );

        CREATE TABLE books (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT    NOT NULL,
            author      TEXT    NOT NULL,
            genre       TEXT    NOT NULL,
            year        INTEGER NOT NULL,          -- год первого издания
            pages       INTEGER NOT NULL,
            price       INTEGER NOT NULL,          -- цена в рублях
            description TEXT    NOT NULL,
            cover       TEXT    NOT NULL,          -- путь к обложке внутри site/covers
            featured    INTEGER NOT NULL DEFAULT 0 -- 1 — показывать в «книгах месяца»
        );

        CREATE TABLE orders (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL REFERENCES users(id),
            book_id     INTEGER NOT NULL REFERENCES books(id),
            quantity    INTEGER NOT NULL,
            total_price INTEGER NOT NULL,          -- цена * количество, считает сервер
            status      TEXT    NOT NULL DEFAULT 'Новый',
            created_at  TEXT    NOT NULL
        );

        CREATE TABLE sessions (
            token      TEXT PRIMARY KEY,           -- случайный токен входа
            user_id    INTEGER NOT NULL REFERENCES users(id),
            created_at TEXT NOT NULL
        );

        CREATE TABLE feedback (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT NOT NULL,
            email      TEXT NOT NULL,
            message    TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
    """)

    cur.executemany(
        "INSERT INTO books (title, author, genre, year, pages, price, description, cover, featured) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        BOOKS,
    )

    conn.commit()

    # проверка наполнения
    (books_count,) = cur.execute("SELECT COUNT(*) FROM books").fetchone()
    (tables,) = cur.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table'").fetchone()
    print(f"База создана: {DB_PATH}")
    print(f"Таблиц: {tables}, книг: {books_count}")
    conn.close()


if __name__ == "__main__":
    with sqlite3.connect(DB_PATH) as conn:
        tables = conn.execute(
            "SELECT name FROM sqlite_master "
            "WHERE type='table' "
            "AND name NOT LIKE 'sqlite_%'"
        ).fetchall()

    if not tables:
        main()
    else:
        print("База данных уже существует.")
