import os
import asyncio
import time
from uuid import UUID

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

app = FastAPI(title='Client site API')
MENU_URL = os.getenv('MENU_SERVICE_URL', 'http://restaurant-menu-service:8000').rstrip('/')
IDENTITY_URL = os.getenv('IDENTITY_SERVICE_URL', 'http://identity-service:8000').rstrip('/')
ORDER_URL = os.getenv('ORDER_SERVICE_URL', 'http://order-service:8000').rstrip('/')
BOOKING_URL = os.getenv('BOOKING_SERVICE_URL', 'http://booking-service:8000').rstrip('/')
GATEWAY_URL = os.getenv('GATEWAY_URL', 'http://gateway-ws:8080').rstrip('/')
INTERNAL_TOKEN = os.getenv('GATEWAY_INTERNAL_TOKEN', '')


async def request_service(method, url, *, timeout=10, **kwargs):
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.request(method, url, **kwargs)
        try:
            data = response.json()
        except ValueError:
            data = {'message': 'Сервис вернул неверный ответ'}
        return JSONResponse(status_code=response.status_code, content=data)
    except httpx.RequestError:
        raise HTTPException(503, 'Сервис временно недоступен')


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/api/site/points')
async def points():
    if not INTERNAL_TOKEN:
        raise HTTPException(503, 'Не настроен GATEWAY_INTERNAL_TOKEN')
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f'{GATEWAY_URL}/api/v1/points', headers={'X-Internal-Token': INTERNAL_TOKEN})
            response.raise_for_status()
            items = [{'id': str(UUID(value['id'])), 'is_online': bool(value['is_online'])} for value in response.json()['points']]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(503, 'Не удалось получить список ресторанов')
    return {'points': items}


@app.get('/api/site/menu')
async def menu(point_id: UUID):
    if not INTERNAL_TOKEN:
        raise HTTPException(503, 'Не настроен GATEWAY_INTERNAL_TOKEN')
    headers = {'X-Internal-Token': INTERNAL_TOKEN}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            listing = await client.get(f'{GATEWAY_URL}/api/v1/points', headers=headers)
            listing.raise_for_status()
            point = next((p for p in listing.json()['points'] if p['id'] == str(point_id)), None)
            if point is None:
                raise HTTPException(404, 'Ресторан не найден')
            if not point['is_online']:
                cached = await client.get(f'{MENU_URL}/api/v1/points/{point_id}/menu', headers=headers)
                if cached.status_code == 200:
                    data = cached.json()
                    data['accepts_online_orders'] = False
                    data['offline'] = True
                    return JSONResponse(content=data)
                raise HTTPException(503, 'Ресторан не в сети, меню недоступно')
            live = await client.get(f'{GATEWAY_URL}/internal/v1/points/{point_id}/menu', headers=headers)
            if live.status_code != 200:
                return JSONResponse(status_code=live.status_code, content={'detail': 'Меню ресторана временно недоступно'})
            version = int(live.json()['menu']['version'])
            for attempt in range(20):
                snapshot = await client.get(f'{MENU_URL}/api/v1/points/{point_id}/menu', headers=headers)
                if snapshot.status_code == 200 and int(snapshot.json()['version']) >= version:
                    return JSONResponse(content=snapshot.json())
                if snapshot.status_code not in (200, 404):
                    break
                await asyncio.sleep(0.2)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        pass
    raise HTTPException(503, 'Меню ресторана временно недоступно')


@app.api_route('/api/site/orders', methods=['GET', 'POST'])
async def orders(request: Request, authorization: str = Header(default=''),
                 idempotency_key: str = Header(default='')):
    if not authorization.startswith('Bearer '):
        raise HTTPException(401, 'Для заказов необходима авторизация')
    headers = {'Authorization': authorization}
    kwargs = {}
    if request.method == 'POST':
        if not idempotency_key:
            raise HTTPException(400, 'Не указан Idempotency-Key')
        headers['Idempotency-Key'] = idempotency_key
        payload = await request.json()
        try:
            payload['point_id'] = str(UUID(str(payload.get('point_id', ''))))
        except (ValueError, AttributeError):
            raise HTTPException(400, 'Выберите ресторан')
        kwargs['json'] = payload
    return await request_service(request.method, f'{ORDER_URL}/api/v1/orders', headers=headers, **kwargs)


@app.post('/api/site/orders/{order_id}/pay')
async def pay_order(order_id: UUID, authorization: str = Header(default='')):
    if not authorization.startswith('Bearer '):
        raise HTTPException(401, 'Для оплаты необходима авторизация')
    if os.getenv('DEMO_PAYMENT_ENABLED', '1') == '0':
        raise HTTPException(404, 'Демо-оплата отключена')
    if not INTERNAL_TOKEN:
        raise HTTPException(503, 'Не настроен GATEWAY_INTERNAL_TOKEN')
    headers = {'Authorization': authorization}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            started = await client.post(f'{ORDER_URL}/api/v1/orders/{order_id}/pay', headers=headers)
            if started.status_code != 200:
                return JSONResponse(status_code=started.status_code, content=started.json())
            payment = started.json()
            transaction_id = payment.get('transaction_id')
            if not transaction_id:
                raise ValueError('Invalid payment payload')
            event = await client.post(
                f'{ORDER_URL}/internal/v1/payment-events',
                headers={'X-Internal-Token': INTERNAL_TOKEN},
                json={
                    'message_id': f'site-fake-payment:{order_id}:{transaction_id}',
                    'order_id': str(order_id),
                    'event_type': 'payment.succeeded',
                    'transaction_id': str(transaction_id),
                },
            )
            if event.status_code != 200:
                return JSONResponse(status_code=event.status_code, content=event.json())
            order = await client.get(f'{ORDER_URL}/api/v1/orders/{order_id}', headers=headers)
            if order.status_code != 200:
                return JSONResponse(status_code=order.status_code, content=order.json())
            return JSONResponse(content=order.json())
    except httpx.RequestError:
        raise HTTPException(503, 'Сервис временно недоступен')
    except ValueError:
        raise HTTPException(502, 'Сервис вернул неверный ответ')


@app.post('/api/site/login')
async def login(request: Request):
    payload = await request.json()
    return await request_service('POST', f'{IDENTITY_URL}/api/v1/customer/login', json=payload)


@app.post('/api/site/register')
async def register(request: Request):
    payload = await request.json()
    return await request_service('POST', f'{IDENTITY_URL}/api/v1/customer/register', json=payload)


def parse_tables(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get('tables'), list):
        raise ValueError('Invalid tables payload')
    tables = []
    seen = set()
    for raw in payload['tables']:
        if not isinstance(raw, dict):
            continue
        number = raw.get('table_number')
        if number is None or isinstance(number, bool):
            continue
        number = str(number).strip()
        if not number or len(number) > 16 or number in seen:
            continue
        capacity = raw.get('capacity')
        if capacity is None or isinstance(capacity, bool):
            continue
        try:
            if isinstance(capacity, float) and not capacity.is_integer():
                continue
            capacity = int(capacity)
        except (TypeError, ValueError):
            continue
        if not 0 < capacity <= 1000:
            continue
        seen.add(number)
        tables.append({'number': number, 'capacity': capacity})
    return tables


@app.get('/api/site/points/{point_id}/tables')
async def booking_tables(point_id: UUID):
    if not INTERNAL_TOKEN:
        raise HTTPException(503, 'Сервис бронирования не настроен')
    headers = {'X-Internal-Token': INTERNAL_TOKEN}
    now = int(time.time() * 1000)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            live = await client.get(f'{GATEWAY_URL}/internal/v1/points/{point_id}/tables/availability',
                                    params={'from_unix_ms': now, 'to_unix_ms': now + 7200000, 'guest_count': 0}, headers=headers)
            if live.status_code != 200:
                raise HTTPException(503, 'Ресторан не в сети или столы недоступны')
            tables = parse_tables(live.json())
            response = await client.put(f'{BOOKING_URL}/internal/v1/points/{point_id}/tables', headers=headers, json={'tables': tables})
            if response.status_code != 200:
                raise HTTPException(503, 'Не удалось синхронизировать столы')
            synced = response.json()['tables']
            if not isinstance(synced, list):
                raise TypeError('Invalid synced tables payload')
            return [{'table_number': str(t['table_number']), 'capacity': int(t['capacity'])} for t in synced]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(503, 'Сервис бронирования временно недоступен')


@app.post('/api/site/points/{point_id}/tables/{table_number}/reservations')
async def book_table(point_id: UUID, table_number: str, request: Request, authorization: str = Header(default=''), idempotency_key: str = Header(default='')):
    if not authorization.startswith('Bearer '):
        raise HTTPException(401, 'Для бронирования необходимо войти')
    try:
        UUID(idempotency_key)
    except ValueError:
        raise HTTPException(400, 'Не указан идентификатор операции')
    from urllib.parse import quote
    return await request_service('POST', f'{BOOKING_URL}/api/v1/points/{point_id}/tables/{quote(table_number, safe="")}/reservations', timeout=20, headers={'Authorization': authorization, 'Idempotency-Key': idempotency_key}, json=await request.json())
