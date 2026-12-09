# Сервер магазина «Читающие мотыльки». ПР3: FastAPI + SQLite.
#
# Запуск из папки проекта:
#     python init_db.py    — один раз, чтобы создать базу с книгами
#     python server.py     — запустить сайт на http://127.0.0.1:8000/
#
# Два обязательных требования безопасности:
#   1. пароли хранятся только в виде хеша (готовая библиотека passlib);
#   2. все SQL-запросы параметризованные — значения передаются отдельно
#      от текста запроса через «?», склейки строк нет ни в одном месте.

import os
import re
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from passlib.hash import pbkdf2_sha256  # готовая библиотека хеширования паролей
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
# путь к базе берётся из переменной окружения, если она задана (см. Dockerfile)
DB_PATH = Path(os.environ.get("SHOP_DB_PATH") or (BASE_DIR /data "shop.db"))

app = FastAPI(
    title="Читающие мотыльки",
    description="Учебный проект ПР3: книжный магазин с базой данных и учётными записями.",
    version="3.0",
)


# ---------- база данных ----------

def db():
    """Новое соединение с базой для одного запроса."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # чтобы строки вели себя как словари
    return conn


def now():
    """Текущая дата-время в виде строки для записи в базу."""
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


# ---------- модели: проверка данных на входе ----------

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=6, max_length=100)


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=100)


class OrderItemIn(BaseModel):
    book_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=99)


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)


class FeedbackIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str = Field(min_length=5, max_length=120)
    message: str = Field(min_length=10, max_length=2000)


# ---------- вспомогательные функции ----------

def valid_email(email: str) -> bool:
    """Простая проверка адреса: что-то@что-то.что-то."""
    return re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", email) is not None


def current_user(request: Request) -> dict:
    """Находит пользователя по токену сессии.

    Токен приходит в заголовке Authorization: Bearer <токен>.
    Права проверяются на сервере, а не только скрытием кнопок в браузере.
    """
    header = request.headers.get("authorization", "")
    if not header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Сначала войдите в аккаунт.")

    token = header[len("Bearer "):].strip()
    with closing(db()) as conn:
        user = conn.execute(
            "SELECT u.id, u.name, u.email, u.created_at "
            "FROM sessions s JOIN users u ON u.id = s.user_id "
            "WHERE s.token = ?",
            (token,),
        ).fetchone()

    if user is None:
        raise HTTPException(status_code=401, detail="Сессия не найдена или истекла. Войдите заново.")
    return dict(user)


def start_session(conn, user_id: int) -> str:
    """Создаёт сессию входа и возвращает токен."""
    token = secrets.token_hex(32)
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
        (token, user_id, now()),
    )
    return token


def book_dict(row) -> dict:
    return dict(row)


# ---------- обработчики API ----------

# 1. Список элементов каталога
@app.get("/api/books")
def books_list():
    with closing(db()) as conn:
        rows = conn.execute("SELECT * FROM books ORDER BY id").fetchall()
    return {"books": [book_dict(r) for r in rows]}


# 2. Один элемент по идентификатору
@app.get("/api/books/{book_id}")
def book_one(book_id: int):
    with closing(db()) as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail=f"Книга с номером {book_id} не найдена.")
    return {"book": book_dict(row)}


# 3. Регистрация
@app.post("/api/register", status_code=201)
def register(data: RegisterIn):
    name = data.name.strip()
    email = data.email.strip().lower()
    password = data.password

    if not valid_email(email):
        raise HTTPException(status_code=400, detail="Проверьте адрес почты, в нём опечатка.")
    if not name:
        raise HTTPException(status_code=400, detail="Заполните имя.")

    with closing(db()) as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=400, detail="Пользователь с такой почтой уже зарегистрирован.")

        # пароль в базу попадает только в виде хеша
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (name, email, pbkdf2_sha256.hash(password), now()),
        )
        user_id = cur.lastrowid
        token = start_session(conn, user_id)
        user = conn.execute(
            "SELECT name, email, created_at FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        conn.commit()

    return {"token": token, "user": dict(user)}


# 4. Вход
@app.post("/api/login")
def login(data: LoginIn):
    email = data.email.strip().lower()

    with closing(db()) as conn:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if user is None or not pbkdf2_sha256.verify(data.password, user["password_hash"]):
            # не уточняем, что именно неверно: почта или пароль
            raise HTTPException(status_code=401, detail="Неверная почта или пароль.")
        token = start_session(conn, user["id"])
        conn.commit()

    return {"token": token, "user": {"name": user["name"], "email": user["email"]}}


# 5. Выход (удаляет сессию)
@app.post("/api/logout")
def logout(request: Request):
    header = request.headers.get("authorization", "")
    if header.startswith("Bearer "):
        token = header[len("Bearer "):].strip()
        with closing(db()) as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
    return {"ok": True}


# 6. Профиль: данные текущего пользователя (только после входа)
@app.get("/api/me")
def me(request: Request):
    user = current_user(request)
    return {"user": user}


# 7. Заказы текущего пользователя (только после входа)
@app.get("/api/my-orders")
def my_orders(request: Request):
    user = current_user(request)
    with closing(db()) as conn:
        rows = conn.execute(
            "SELECT o.id, o.quantity, o.total_price, o.status, o.created_at, "
            "       b.title, b.author "
            "FROM orders o JOIN books b ON b.id = o.book_id "
            "WHERE o.user_id = ? ORDER BY o.id DESC",
            (user["id"],),
        ).fetchall()
    return {"orders": [dict(r) for r in rows]}


# 8. Создание заказа (только после входа)
@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, request: Request):
    user = current_user(request)
    order_ids = []
    total = 0

    with closing(db()) as conn:
        for item in data.items:
            book = conn.execute("SELECT * FROM books WHERE id = ?", (item.book_id,)).fetchone()
            if book is None:
                raise HTTPException(status_code=404, detail=f"Книга с номером {item.book_id} не найдена.")

            # сумму считаем на сервере по цене из базы, а не по данным из браузера
            amount = book["price"] * item.quantity
            cur = conn.execute(
                "INSERT INTO orders (user_id, book_id, quantity, total_price, status, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (user["id"], book["id"], item.quantity, amount, "Новый", now()),
            )
            order_ids.append(cur.lastrowid)
            total += amount
        conn.commit()

    return {"order_ids": order_ids, "total": total, "message": "Заказ оформлен."}


# 9. Форма обратной связи: сохраняем сообщение в базу
@app.post("/api/feedback", status_code=201)
def feedback(data: FeedbackIn):
    email = data.email.strip().lower()
    if not valid_email(email):
        raise HTTPException(status_code=400, detail="Проверьте адрес почты, в нём опечатка.")

    with closing(db()) as conn:
        conn.execute(
            "INSERT INTO feedback (name, email, message, created_at) VALUES (?, ?, ?, ?)",
            (data.name.strip(), email, data.message.strip(), now()),
        )
        conn.commit()

    return {"message": "Сообщение сохранено, ответим на указанную почту."}


# Понятная ошибка вместо «сухого» 422, если пришли данные не того вида
@app.exception_handler(RequestValidationError)
def validation_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content={"detail": "Проверьте правильность заполнения полей."})


# Главная страница — main.html (StaticFiles отдаёт её по адресу /main.html,
# здесь делаем редирект, чтобы открывался просто корень сайта)
@app.get("/", include_in_schema=False)
def index():
    return RedirectResponse("/main.html")


# Статические страницы сайта (main.html, catalog.html, ...) отдаёт тот же сервер.
# Монтируем после всех /api-обработчиков, чтобы они проверялись первыми.
app.mount("/", StaticFiles(directory=BASE_DIR / "site", html=True), name="site")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=os.environ.get("SHOP_HOST", "127.0.0.1"),
        port=int(os.environ.get("SHOP_PORT", "8000")),
    )
