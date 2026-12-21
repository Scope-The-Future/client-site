Сайт подключается к сервисам cloud-platform через FastAPI-посредник и nginx из infra.
Для развёртывания нужны ветки order-service и restaurant-menu-service из PR #14 и #20 cloud-platform, а также ветка подключения в infra.

Переменные FastAPI:
Все активные рестораны получаются через gateway, включая отключённые точки. Меню онлайн-точки запрашивается через WebSocket; для офлайн-точки показывается сохранённое меню без возможности заказа.
GATEWAY_INTERNAL_TOKEN — внутренний токен сервисов; хранить только на сервере.
MENU_SERVICE_URL — адрес restaurant-menu-service, по умолчанию http://restaurant-menu-service:8000.
ORDER_SERVICE_URL — адрес order-service, по умолчанию http://order-service:8000.

Регистрация и вход клиента выполняются через identity-service. JWT действует 10 минут; после истечения необходимо войти заново. Успешное создание заказа не означает оплату или передачу на кухню.
