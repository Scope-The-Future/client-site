Сайт меню и заказов — React + FastAPI

frontend/ — интерфейс, стили и иллюстрации.
backend/ — демонстрационные меню и заказы.

Запуск backend (Python 3.11+), первый терминал:
  cd backend
  python -m venv .venv
  source .venv/bin/activate
  python -m pip install -r requirements.txt
  uvicorn app.main:app --host 127.0.0.1 --port 8001

На Windows вместо source выполнить: .venv\Scripts\activate

Запуск frontend (Node.js 22+), второй терминал:
  cd frontend
  npm install
  npm run dev

Открыть http://localhost:5173

Vite передаёт запросы /api/demo в FastAPI на порту 8001.
Данные демонстрационные. Оплаты и отправки на кухню нет.
Корзина и новые демо-заказы сбрасываются при обновлении страницы.
Сборки и проверки не запускались.
