import os
from uuid import UUID

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

app = FastAPI(title='Client site API')
MENU_URL = os.getenv('MENU_SERVICE_URL', 'http://restaurant-menu-service:8000').rstrip('/')
IDENTITY_URL = os.getenv('IDENTITY_SERVICE_URL', 'http://identity-service:8000').rstrip('/')
ORDER_URL = os.getenv('ORDER_SERVICE_URL', 'http://order-service:8000').rstrip('/')
INTERNAL_TOKEN = os.getenv('GATEWAY_INTERNAL_TOKEN', '')


async def request_service(method, url, **kwargs):
    try:
        async with httpx.AsyncClient(timeout=10) as client:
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
    return await request_service('GET', f'{MENU_URL}/api/v1/points',
                                 headers={'X-Internal-Token': INTERNAL_TOKEN})


@app.get('/api/site/menu')
async def menu(point_id: UUID):
    if not INTERNAL_TOKEN:
        raise HTTPException(503, 'Не настроен GATEWAY_INTERNAL_TOKEN')
    return await request_service('GET', f'{MENU_URL}/api/v1/points/{point_id}/menu',
                                 headers={'X-Internal-Token': INTERNAL_TOKEN})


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


@app.post('/api/site/login')
async def login(request: Request):
    payload = await request.json()
    return await request_service('POST', f'{IDENTITY_URL}/api/v1/customer/login', json=payload)


@app.post('/api/site/register')
async def register(request: Request):
    payload = await request.json()
    return await request_service('POST', f'{IDENTITY_URL}/api/v1/customer/register', json=payload)
