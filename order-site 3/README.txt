Сайт подключается к сервисам cloud-platform через FastAPI-посредник и nginx из infra.
Для развёртывания нужны ветки order-service и restaurant-menu-service из PR #14 и #20 cloud-platform, а также ветка подключения в infra.

Переменные FastAPI:
Рестораны с загруженным меню получаются через API сервиса меню; пользователь выбирает ресторан на сайте.
GATEWAY_INTERNAL_TOKEN — внутренний токен сервисов; хранить только на сервере.
MENU_SERVICE_URL — адрес restaurant-menu-service, по умолчанию http://restaurant-menu-service:8000.
ORDER_SERVICE_URL — адрес order-service, по умолчанию http://order-service:8000.

Для входа нужен существующий активный клиентский аккаунт и identity-service из ветки feature/customer-login. JWT действует 10 минут; после истечения необходимо войти заново. Регистрация пока не реализована. Успешное создание заказа не означает оплату или передачу на кухню.
