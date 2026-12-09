# Образ «Читающие мотыльки»: python:3.12-slim, uvicorn, база SQLite на томе.
# Сборка:  docker build -t bookshop .
# Запуск:  docker run -d -p 8000:8000 -v shopdata:/data --name bookshop bookshop
FROM python:3.12-slim

WORKDIR /app

# зависимости копируем отдельно — слой кешируется при пересборке кода
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# файл базы живёт вне слоёв контейнера и переживает пересоздание
RUN mkdir -p /data
ENV SHOP_DB_PATH=/data/shop.db


EXPOSE 8000
CMD ["sh", "-c", "python init_db.py && exec uvicorn server:app --host 0.0.0.0 --port ${PORT:-${SHOP_PORT:-8000}}"]
